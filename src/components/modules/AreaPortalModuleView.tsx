import { FormEvent, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowUpRight,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Download,
  Edit3,
  FileSpreadsheet,
  FileText,
  KeyRound,
  Lock,
  LogOut,
  Plus,
  RefreshCw,
  Search,
  Shield,
  Trash2,
  UserCheck,
  UserPlus,
  Users,
  Wifi,
  X,
} from 'lucide-react';
import { INSTITUTIONAL_META, WorkOrder, WORK_ORDERS } from '../../data/activitiesData';
import { OfficialLogo } from '../OfficialLogo';
import {
  AREA_BY_ID,
  AREA_DEFINITIONS,
  AreaActivityReportRecord,
  AreaId,
  AreaModuleLinkId,
  AreaRecordStatus,
  PublicAreaUser,
} from '../../utils/areaWorkspaceTypes';
import {
  AreaAuthSession,
  AreaSyncConnectionStatus,
  AreaWorkspaceSocketClient,
  OnlineAreaPresence,
  adminCreateAreaUser,
  adminUpdateAreaUser,
  claimAreaUser,
  createAreaRecord,
  deleteAreaRecord,
  exportAreaRecordsCsv,
  fetchAreaWorkspaceRecords,
  generateAreaUserReportPdfBlob,
  loginAreaUser,
  updateAreaRecord,
} from '../../utils/areaWorkspaceClient';

interface AreaPortalModuleViewProps {
  session: AreaAuthSession | null;
  onSessionChange: (next: AreaAuthSession | null) => void;
  onOpenModule: (moduleId: AreaModuleLinkId) => void;
  workOrders?: WorkOrder[];
  onPopupOpenChange?: (isOpen: boolean) => void;
}

type PortalTab = 'mi_parte' | 'tablero_vivo' | 'admin_cuentas';

const RECORD_STATUS_OPTIONS: AreaRecordStatus[] = [
  'Borrador',
  'En Progreso',
  'Completado',
  'Requiere Revisión',
];

const TANK_REF_OPTIONS = [
  'Multitanque',
  ...INSTITUTIONAL_META.tanques,
  'Planta / Talleres',
];

function getTodayYmd(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function getStatusTextClass(status: AreaRecordStatus): string {
  if (status === 'Completado') return 'text-emerald-700';
  if (status === 'Requiere Revisión') return 'text-rose-700';
  if (status === 'En Progreso') return 'text-sky-700';
  return 'text-slate-600';
}

export function AreaPortalModuleView({
  session,
  onSessionChange,
  onOpenModule,
  workOrders = WORK_ORDERS,
  onPopupOpenChange,
}: AreaPortalModuleViewProps) {
  const [users, setUsers] = useState<PublicAreaUser[]>([]);
  const [records, setRecords] = useState<AreaActivityReportRecord[]>([]);
  const [presence, setPresence] = useState<OnlineAreaPresence[]>([]);
  const [syncStatus, setSyncStatus] = useState<AreaSyncConnectionStatus>('connecting');
  const [activeTab, setActiveTab] = useState<PortalTab>('mi_parte');

  // Auth / Login selection state
  const [showSwitcher, setShowSwitcher] = useState<boolean>(() => !session);
  const [selectedLoginUserId, setSelectedLoginUserId] = useState<string>('');
  const [loginUsernameInput, setLoginUsernameInput] = useState<string>('');
  const [loginPassword, setLoginPassword] = useState<string>('');
  const [claimFullName, setClaimFullName] = useState<string>('');
  const [claimPassword, setClaimPassword] = useState<string>('');
  const [claimConfirm, setClaimConfirm] = useState<string>('');
  const [authSubmitting, setAuthSubmitting] = useState<boolean>(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [feedbackBanner, setFeedbackBanner] = useState<string | null>(null);

  // Filters
  const [onlyMyRecords, setOnlyMyRecords] = useState<boolean>(false);
  const [filterAreaId, setFilterAreaId] = useState<AreaId | 'all'>('all');
  const [filterStatus, setFilterStatus] = useState<AreaRecordStatus | 'all'>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');

  // Create/Edit record modal state
  const [isEditorOpen, setIsEditorOpen] = useState<boolean>(false);
  const [editingRecord, setEditingRecord] = useState<AreaActivityReportRecord | null>(null);
  const [formAreaId, setFormAreaId] = useState<AreaId>('planificacion');
  const [formTitle, setFormTitle] = useState<string>('');
  const [formActivityType, setFormActivityType] = useState<string>('');
  const [formTankRef, setFormTankRef] = useState<string>(INSTITUTIONAL_META.tanques[0]);
  const [formOtRef, setFormOtRef] = useState<string>('');
  const [formDateYmd, setFormDateYmd] = useState<string>(getTodayYmd);
  const [formStatus, setFormStatus] = useState<AreaRecordStatus>('En Progreso');
  const [formProgressPct, setFormProgressPct] = useState<string>('50');
  const [formHoursSpent, setFormHoursSpent] = useState<string>('4');
  const [formSummary, setFormSummary] = useState<string>('');
  const [formFindings, setFormFindings] = useState<string>('');
  const [formActions, setFormActions] = useState<string>('');
  const [formEditSummary, setFormEditSummary] = useState<string>('');
  const [formSaving, setFormSaving] = useState<boolean>(false);
  const [formError, setFormError] = useState<string | null>(null);

  // Expanded record audit history & delete confirmation
  const [expandedRecordId, setExpandedRecordId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  // Admin: create / edit account modal
  const [isNewUserModalOpen, setIsNewUserModalOpen] = useState<boolean>(false);
  const [newUserFullName, setNewUserFullName] = useState<string>('');
  const [newUserUsername, setNewUserUsername] = useState<string>('');
  const [newUserRoleTitle, setNewUserRoleTitle] = useState<string>('');
  const [newUserPrimaryArea, setNewUserPrimaryArea] = useState<AreaId>('planificacion');
  const [newUserAllowedAreas, setNewUserAllowedAreas] = useState<AreaId[]>(['planificacion']);
  const [newUserInitialPassword, setNewUserInitialPassword] = useState<string>('');
  const [newUserIsAdmin, setNewUserIsAdmin] = useState<boolean>(false);
  const [newUserSaving, setNewUserSaving] = useState<boolean>(false);
  const [newUserError, setNewUserError] = useState<string | null>(null);

  const [copiedUserId, setCopiedUserId] = useState<string | null>(null);

  const socketRef = useRef<AreaWorkspaceSocketClient | null>(null);
  const sessionRef = useRef<AreaAuthSession | null>(session);
  sessionRef.current = session;

  useEffect(() => {
    onPopupOpenChange?.(isEditorOpen || isNewUserModalOpen);
  }, [isEditorOpen, isNewUserModalOpen, onPopupOpenChange]);

  // Pre-select login user from URL ?user= or ?area=
  useEffect(() => {
    if (typeof window === 'undefined' || users.length === 0 || selectedLoginUserId) return;
    const params = new URLSearchParams(window.location.search);
    const userHint = params.get('user')?.trim().toLowerCase();
    const areaHint = params.get('area')?.trim().toLowerCase();
    if (userHint) {
      const found = users.find(
        (u) => u.id.toLowerCase() === userHint || u.username.toLowerCase() === userHint
      );
      if (found) {
        setSelectedLoginUserId(found.id);
        setClaimFullName(found.fullName);
        return;
      }
    }
    if (areaHint) {
      const found = users.find((u) => u.primaryArea.toLowerCase() === areaHint);
      if (found) {
        setSelectedLoginUserId(found.id);
        setClaimFullName(found.fullName);
      }
    }
  }, [users, selectedLoginUserId]);

  const upsertRecordLocally = useCallback((incoming: AreaActivityReportRecord) => {
    setRecords((prev) => {
      const existsIdx = prev.findIndex((r) => r.id === incoming.id);
      if (existsIdx === -1) {
        return [incoming, ...prev];
      }
      const next = [...prev];
      next[existsIdx] = incoming;
      return next;
    });
  }, []);

  useEffect(() => {
    const client = new AreaWorkspaceSocketClient({
      onStatusChange: setSyncStatus,
      onInit: ({ users: initUsers, records: initRecords, presence: initPresence }) => {
        setUsers(initUsers);
        setRecords(initRecords);
        setPresence(initPresence);
      },
      onUsersUpdated: (nextUsers) => {
        setUsers(nextUsers);
        if (sessionRef.current) {
          const updatedSelf = nextUsers.find((u) => u.id === sessionRef.current?.user.id);
          if (updatedSelf) {
            if (!updatedSelf.active) {
              onSessionChange(null);
            } else {
              onSessionChange({
                token: sessionRef.current.token,
                user: updatedSelf,
              });
            }
          }
        }
      },
      onPresenceUpdate: setPresence,
      onRecordCreated: upsertRecordLocally,
      onRecordUpdated: upsertRecordLocally,
      onRecordDeleted: (deletedId) => {
        setRecords((prev) => prev.filter((r) => r.id !== deletedId));
      },
    });

    socketRef.current = client;
    client.start({
      token: session?.token,
      userName: session?.user.fullName || 'Visitante en Línea',
      areaLabel: session?.user.primaryArea || 'consulta',
    });

    return () => {
      client.dispose();
      socketRef.current = null;
    };
    // Intentionally mounted once; identity updates are pushed via updateIdentity below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [upsertRecordLocally]);

  useEffect(() => {
    socketRef.current?.updateIdentity({
      token: session?.token,
      userName: session?.user.fullName || 'Visitante en Línea',
      areaLabel: session?.user.primaryArea || 'consulta',
    });
    if (session) {
      setShowSwitcher(false);
    }
  }, [session]);

  const selectedLoginUser = useMemo(
    () => users.find((u) => u.id === selectedLoginUserId) ?? null,
    [users, selectedLoginUserId]
  );

  const handleSelectAccountCard = (user: PublicAreaUser) => {
    setSelectedLoginUserId(user.id);
    setLoginUsernameInput(user.username);
    setClaimFullName(user.fullName);
    setLoginPassword('');
    setClaimPassword('');
    setClaimConfirm('');
    setAuthError(null);
  };

  const handleClaimAccount = async (e: FormEvent) => {
    e.preventDefault();
    if (!selectedLoginUser) return;
    setAuthError(null);

    if (claimPassword.trim().length < 4) {
      setAuthError('La clave personal debe tener al menos 4 caracteres.');
      return;
    }
    if (claimPassword.trim() !== claimConfirm.trim()) {
      setAuthError('Las claves ingresadas no coinciden.');
      return;
    }

    setAuthSubmitting(true);
    const res = await claimAreaUser({
      userId: selectedLoginUser.id,
      password: claimPassword.trim(),
      fullName: claimFullName.trim() || selectedLoginUser.fullName,
    });
    setAuthSubmitting(false);

    if (!res.ok) {
      setAuthError(res.error);
      return;
    }

    onSessionChange(res.session);
    setClaimPassword('');
    setClaimConfirm('');
    setShowSwitcher(false);
    setActiveTab('mi_parte');
    setFeedbackBanner(
      `Acceso personal activado para ${res.session.user.fullName} (${AREA_BY_ID[res.session.user.primaryArea]?.shortLabel}).`
    );
  };

  const handleLoginAccount = async (e: FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    if (!loginPassword.trim()) {
      setAuthError('Ingrese su clave personal.');
      return;
    }

    setAuthSubmitting(true);
    const res = await loginAreaUser({
      userId: selectedLoginUser?.id,
      username: selectedLoginUser ? undefined : loginUsernameInput.trim(),
      password: loginPassword.trim(),
    });
    setAuthSubmitting(false);

    if (!res.ok) {
      setAuthError(res.error);
      return;
    }

    onSessionChange(res.session);
    setLoginPassword('');
    setShowSwitcher(false);
    setActiveTab('mi_parte');
    setFeedbackBanner(
      `Sesión iniciada en línea como ${res.session.user.fullName}.`
    );
  };

  const handleLogout = () => {
    onSessionChange(null);
    setShowSwitcher(true);
    setFeedbackBanner('Sesión cerrada correctamente.');
  };

  const handleManualRefresh = async () => {
    const res = await fetchAreaWorkspaceRecords();
    if (res.ok) {
      setRecords(res.records);
      setPresence(res.presence);
      setFeedbackBanner('Registros sincronizados con el servidor en línea.');
    }
  };

  const allowedAreasForUser = useMemo(() => {
    if (!session) return [];
    if (session.user.isAdmin) return AREA_DEFINITIONS;
    return AREA_DEFINITIONS.filter((a) => session.user.allowedAreas.includes(a.id));
  }, [session]);

  const openCreateRecordModal = (presetArea?: AreaId) => {
    if (!session) {
      setShowSwitcher(true);
      setAuthError('Inicie sesión con su usuario de área para registrar su parte.');
      return;
    }
    const targetArea =
      presetArea && (session.user.isAdmin || session.user.allowedAreas.includes(presetArea))
        ? presetArea
        : session.user.primaryArea;
    const areaDef = AREA_BY_ID[targetArea];

    setEditingRecord(null);
    setFormAreaId(targetArea);
    setFormTitle('');
    setFormActivityType(areaDef.defaultActivityTypes[0] ?? 'Parte Diario de Área');
    setFormTankRef(INSTITUTIONAL_META.tanques[0]);
    setFormOtRef('');
    setFormDateYmd(getTodayYmd());
    setFormStatus('En Progreso');
    setFormProgressPct('50');
    setFormHoursSpent('4');
    setFormSummary('');
    setFormFindings('');
    setFormActions('');
    setFormEditSummary('');
    setFormError(null);
    setIsEditorOpen(true);
  };

  const openEditRecordModal = (rec: AreaActivityReportRecord) => {
    if (!session) {
      setShowSwitcher(true);
      return;
    }
    setEditingRecord(rec);
    setFormAreaId(rec.areaId);
    setFormTitle(rec.title);
    setFormActivityType(rec.activityType);
    setFormTankRef(rec.tankRef);
    setFormOtRef(rec.otRef);
    setFormDateYmd(rec.dateYmd);
    setFormStatus(rec.status);
    setFormProgressPct(String(rec.progressPct));
    setFormHoursSpent(String(rec.hoursSpent));
    setFormSummary(rec.summary);
    setFormFindings(rec.findingsOrNotes);
    setFormActions(rec.correctiveActions);
    setFormEditSummary('');
    setFormError(null);
    setIsEditorOpen(true);
  };

  const canEditRecord = useCallback(
    (rec: AreaActivityReportRecord): boolean => {
      if (!session) return false;
      return (
        session.user.isAdmin ||
        rec.authorUserId === session.user.id ||
        session.user.allowedAreas.includes(rec.areaId)
      );
    },
    [session]
  );

  const canDeleteRecord = useCallback(
    (rec: AreaActivityReportRecord): boolean => {
      if (!session) return false;
      return session.user.isAdmin || rec.authorUserId === session.user.id;
    },
    [session]
  );

  const handleSaveRecord = async (e: FormEvent) => {
    e.preventDefault();
    if (!session) return;
    setFormError(null);

    if (!formTitle.trim()) {
      setFormError('Ingrese el título de la actividad o reporte.');
      return;
    }

    const parsedPct = Math.max(0, Math.min(100, Number(formProgressPct) || 0));
    const parsedHours = Math.max(0, Number(formHoursSpent) || 0);

    setFormSaving(true);
    if (editingRecord) {
      const res = await updateAreaRecord(session.token, editingRecord.id, {
        title: formTitle.trim(),
        activityType: formActivityType.trim() || 'Parte Diario de Área',
        tankRef: formTankRef.trim() || 'Multitanque',
        otRef: formOtRef.trim(),
        dateYmd: formDateYmd,
        status: formStatus,
        progressPct: parsedPct,
        hoursSpent: parsedHours,
        summary: formSummary.trim(),
        findingsOrNotes: formFindings.trim(),
        correctiveActions: formActions.trim(),
        editSummary: formEditSummary.trim() || undefined,
      });
      setFormSaving(false);
      if (!res.ok) {
        setFormError(res.error);
        return;
      }
      upsertRecordLocally(res.record);
      setIsEditorOpen(false);
      setFeedbackBanner(`Registro actualizado en línea (Rev. ${res.record.revision}).`);
    } else {
      const mutationId = `mut-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
      const res = await createAreaRecord(session.token, {
        clientMutationId: mutationId,
        areaId: formAreaId,
        title: formTitle.trim(),
        activityType: formActivityType.trim() || 'Parte Diario de Área',
        tankRef: formTankRef.trim() || 'Multitanque',
        otRef: formOtRef.trim(),
        dateYmd: formDateYmd,
        status: formStatus,
        progressPct: parsedPct,
        hoursSpent: parsedHours,
        summary: formSummary.trim(),
        findingsOrNotes: formFindings.trim(),
        correctiveActions: formActions.trim(),
      });
      setFormSaving(false);
      if (!res.ok) {
        setFormError(res.error);
        return;
      }
      upsertRecordLocally(res.record);
      setIsEditorOpen(false);
      setFeedbackBanner(
        `Parte "${res.record.title}" publicado en línea para ${AREA_BY_ID[res.record.areaId]?.shortLabel}.`
      );
    }
  };

  const handleConfirmDeleteRecord = async (recordId: string) => {
    if (!session) return;
    const res = await deleteAreaRecord(session.token, recordId);
    if (!res.ok) {
      setFeedbackBanner(res.error);
      return;
    }
    setRecords((prev) => prev.filter((r) => r.id !== recordId));
    setConfirmDeleteId(null);
    setFeedbackBanner('Registro eliminado del tablero en línea.');
  };

  const filteredRecords = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return records.filter((rec) => {
      if (activeTab === 'mi_parte' && session) {
        if (onlyMyRecords && rec.authorUserId !== session.user.id) return false;
        if (!session.user.isAdmin && !session.user.allowedAreas.includes(rec.areaId)) {
          return false;
        }
      }
      if (filterAreaId !== 'all' && rec.areaId !== filterAreaId) return false;
      if (filterStatus !== 'all' && rec.status !== filterStatus) return false;
      if (!q) return true;
      return (
        rec.title.toLowerCase().includes(q) ||
        rec.authorName.toLowerCase().includes(q) ||
        rec.tankRef.toLowerCase().includes(q) ||
        rec.otRef.toLowerCase().includes(q) ||
        rec.summary.toLowerCase().includes(q) ||
        rec.activityType.toLowerCase().includes(q)
      );
    });
  }, [records, activeTab, session, onlyMyRecords, filterAreaId, filterStatus, searchQuery]);

  const handleDownloadPdfReport = () => {
    const targetRecords = filteredRecords.length > 0 ? filteredRecords : records;
    const areaTitle =
      filterAreaId !== 'all'
        ? AREA_BY_ID[filterAreaId]?.label
        : session
          ? AREA_BY_ID[session.user.primaryArea]?.label
          : 'Consolidado Multi-Área SGM API 653';
    const blob = generateAreaUserReportPdfBlob({
      records: targetRecords,
      areaTitle,
      generatedByName: session?.user.fullName || 'Consulta SGM API 653',
      generatedByRole: session?.user.roleTitle || 'Control Operativo',
      filterSummary: [
        onlyMyRecords ? 'Solo mis registros' : 'Todos los autorizados',
        filterAreaId === 'all' ? 'Todas las áreas' : AREA_BY_ID[filterAreaId]?.shortLabel,
        filterStatus === 'all' ? 'Todos los estatus' : filterStatus,
      ].join(' · '),
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Reporte-Area-${session?.user.primaryArea || 'SGM'}-${getTodayYmd()}.pdf`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const handleDownloadCsvReport = () => {
    const targetRecords = filteredRecords.length > 0 ? filteredRecords : records;
    exportAreaRecordsCsv(
      targetRecords,
      `Parte-Area-${session?.user.primaryArea || 'SGM'}`
    );
  };

  const handleCreateAdminUser = async (e: FormEvent) => {
    e.preventDefault();
    if (!session?.user.isAdmin) return;
    setNewUserError(null);

    if (!newUserFullName.trim() || !newUserUsername.trim()) {
      setNewUserError('Indique el nombre completo y el nombre de usuario único.');
      return;
    }

    setNewUserSaving(true);
    const res = await adminCreateAreaUser(session.token, {
      fullName: newUserFullName.trim(),
      username: newUserUsername.trim().toLowerCase(),
      roleTitle: newUserRoleTitle.trim() || `Responsable de ${AREA_BY_ID[newUserPrimaryArea]?.shortLabel}`,
      primaryArea: newUserPrimaryArea,
      allowedAreas: Array.from(new Set([newUserPrimaryArea, ...newUserAllowedAreas])),
      isAdmin: newUserIsAdmin,
      initialPassword: newUserInitialPassword.trim() || undefined,
    });
    setNewUserSaving(false);

    if (!res.ok) {
      setNewUserError(res.error);
      return;
    }

    setUsers((prev) => {
      if (prev.some((u) => u.id === res.user.id)) return prev;
      return [...prev, res.user];
    });
    setIsNewUserModalOpen(false);
    setNewUserFullName('');
    setNewUserUsername('');
    setNewUserRoleTitle('');
    setNewUserInitialPassword('');
    setNewUserIsAdmin(false);
    setFeedbackBanner(
      `Usuario "${res.user.username}" creado para el área de ${AREA_BY_ID[res.user.primaryArea]?.shortLabel}.`
    );
  };

  const handleToggleUserActive = async (target: PublicAreaUser) => {
    if (!session?.user.isAdmin || target.id === 'PER-001') return;
    const res = await adminUpdateAreaUser(session.token, target.id, {
      active: !target.active,
    });
    if (res.ok) {
      setUsers((prev) => prev.map((u) => (u.id === res.user.id ? res.user : u)));
      setFeedbackBanner(
        `Usuario ${res.user.username} ${res.user.active ? 'activado' : 'suspendido'}.`
      );
    }
  };

  const handleResetUserPassword = async (target: PublicAreaUser) => {
    if (!session?.user.isAdmin) return;
    const res = await adminUpdateAreaUser(session.token, target.id, {
      resetPassword: true,
    });
    if (res.ok) {
      setUsers((prev) => prev.map((u) => (u.id === res.user.id ? res.user : u)));
      setFeedbackBanner(
        `Clave de "${res.user.username}" reiniciada. El responsable podrá fijar una nueva clave al ingresar.`
      );
    }
  };

  const handleCopyDirectUserLink = async (u: PublicAreaUser) => {
    if (typeof window === 'undefined') return;
    const url = `${window.location.origin}${window.location.pathname}?module=area_portal&user=${encodeURIComponent(u.username)}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopiedUserId(u.id);
      window.setTimeout(() => setCopiedUserId((curr) => (curr === u.id ? null : curr)), 2200);
    } catch {
      setFeedbackBanner(`Enlace directo: ${url}`);
    }
  };

  const areaMetrics = useMemo(() => {
    return AREA_DEFINITIONS.map((def) => {
      const areaRecs = records.filter((r) => r.areaId === def.id);
      const completed = areaRecs.filter((r) => r.status === 'Completado').length;
      const review = areaRecs.filter((r) => r.status === 'Requiere Revisión').length;
      const hours = areaRecs.reduce((acc, r) => acc + (r.hoursSpent || 0), 0);
      return {
        def,
        total: areaRecs.length,
        completed,
        review,
        hours,
      };
    });
  }, [records]);

  const userLinkedModules = useMemo(() => {
    if (!session) return [];
    const seen = new Set<AreaModuleLinkId>();
    const list: Array<{ id: AreaModuleLinkId; label: string; areaShort: string }> = [];
    session.user.allowedAreas.forEach((areaId) => {
      const def = AREA_BY_ID[areaId];
      if (!def) return;
      def.linkedModules.forEach((mod) => {
        if (!seen.has(mod.id)) {
          seen.add(mod.id);
          list.push({ id: mod.id, label: mod.label, areaShort: def.shortLabel });
        }
      });
    });
    return list;
  }, [session]);

  return (
    <div className="space-y-4">
      {/* Top Online Session & Sync Status Bar */}
      <section className="rounded-xl border border-slate-200 bg-white p-4">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex min-w-0 items-start gap-3 sm:items-center">
            <OfficialLogo className="h-10 w-auto" frameClassName="px-1.5 py-0.5" />
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                <h2 className="text-sm font-bold text-slate-900 sm:text-base">
                  {session
                    ? session.user.fullName
                    : 'Acceso Personal por Área — Sin Sesión Activa'}
                </h2>
                <span className="text-xs font-semibold text-slate-500">·</span>
                <span className="text-xs font-semibold text-sky-700">
                  {session
                    ? `${AREA_BY_ID[session.user.primaryArea]?.label ?? session.user.primaryArea}`
                    : 'Seleccione su cuenta de área para editar y emitir reportes en línea'}
                </span>
              </div>
            <div className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-slate-600 tabular-nums">
              <span className="inline-flex items-center gap-1 font-medium">
                <Wifi
                  className={`h-3.5 w-3.5 ${
                    syncStatus === 'connected'
                      ? 'text-emerald-600'
                      : syncStatus === 'http_fallback'
                        ? 'text-amber-600'
                        : 'text-slate-400'
                  }`}
                />
                {syncStatus === 'connected'
                  ? 'En línea (WebSocket tiempo real)'
                  : syncStatus === 'http_fallback'
                    ? 'En línea (Sincronización HTTP)'
                    : 'Conectando al servidor...'}
              </span>
              <span className="text-slate-300">·</span>
              <span className="font-semibold text-slate-700">
                {presence.length} conectado(s) ahora
              </span>
              {session && (
                <>
                  <span className="text-slate-300">·</span>
                  <span>Usuario: @{session.user.username}</span>
                  <span className="text-slate-300">·</span>
                  <span>
                    Áreas:{' '}
                    {session.user.allowedAreas
                      .map((a) => AREA_BY_ID[a]?.shortLabel ?? a)
                      .join(', ')}
                  </span>
                </>
              )}
            </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleManualRefresh}
              className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:border-sky-600 hover:text-sky-700"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              <span>Sincronizar</span>
            </button>

            <button
              type="button"
              onClick={() => setShowSwitcher((prev) => !prev)}
              className="inline-flex items-center gap-1.5 rounded-md border border-sky-300 bg-sky-50 px-3 py-1.5 text-xs font-bold text-sky-900 hover:bg-sky-100"
            >
              <KeyRound className="h-3.5 w-3.5 text-sky-700" />
              <span>{session ? 'Cambiar Usuario' : 'Iniciar Sesión'}</span>
            </button>

            {session && (
              <button
                type="button"
                onClick={handleLogout}
                className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:border-rose-300 hover:text-rose-700"
              >
                <LogOut className="h-3.5 w-3.5" />
                <span>Cerrar Sesión</span>
              </button>
            )}
          </div>
        </div>

        {feedbackBanner && (
          <div className="mt-3 flex items-center justify-between gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-900">
            <span className="inline-flex items-center gap-1.5">
              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-700" />
              {feedbackBanner}
            </span>
            <button
              type="button"
              onClick={() => setFeedbackBanner(null)}
              className="text-emerald-700 hover:text-emerald-950"
              aria-label="Cerrar aviso"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}
      </section>

      {/* Account Selection & Login / Claim Panel */}
      {(showSwitcher || !session) && (
        <section className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-3">
            <div>
              <h3 className="text-sm font-bold text-slate-900">
                Cuentas Personales por Área Operativa
              </h3>
              <p className="text-xs text-slate-600">
                Cada responsable puede seleccionar su área y activar su clave personal la primera vez para ingresar, editar y emitir sus partes desde cualquier dispositivo en línea.
              </p>
            </div>
            {session && (
              <button
                type="button"
                onClick={() => setShowSwitcher(false)}
                className="text-xs font-semibold text-slate-600 hover:text-slate-900"
              >
                Ocultar selector
              </button>
            )}
          </div>

          <div className="mt-3 grid grid-cols-1 gap-4 lg:grid-cols-12">
            {/* Left: User Cards by Area */}
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:col-span-7">
              {users
                .filter((u) => u.active)
                .map((u) => {
                  const areaDef = AREA_BY_ID[u.primaryArea];
                  const isSelected = selectedLoginUserId === u.id;
                  const isOnline = presence.some((p) => p.userId === u.id);
                  return (
                    <button
                      key={u.id}
                      type="button"
                      onClick={() => handleSelectAccountCard(u)}
                      className={`rounded-lg border p-3 text-left transition-colors ${
                        isSelected
                          ? 'border-sky-600 bg-sky-50'
                          : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="text-[11px] font-bold uppercase tracking-wide text-sky-800">
                            {areaDef?.shortLabel ?? u.primaryArea}
                            {u.isAdmin ? ' · Admin' : ''}
                          </div>
                          <div className="mt-0.5 truncate text-xs font-bold text-slate-900">
                            {u.fullName}
                          </div>
                          <div className="truncate text-[11px] text-slate-600">
                            {u.roleTitle}
                          </div>
                        </div>
                        <span
                          className={`shrink-0 text-[11px] font-semibold ${
                            u.hasPassword ? 'text-emerald-700' : 'text-amber-700'
                          }`}
                        >
                          {u.hasPassword ? 'Clave activa' : 'Sin activar'}
                        </span>
                      </div>
                      <div className="mt-2 flex flex-wrap items-center gap-x-2 text-[11px] text-slate-500">
                        <span className="font-mono">@{u.username}</span>
                        <span>·</span>
                        <span>{isOnline ? 'En línea ahora' : 'Disponible'}</span>
                      </div>
                    </button>
                  );
                })}
            </div>

            {/* Right: Claim or Login Form */}
            <div className="rounded-lg border border-slate-200 bg-slate-50 p-4 lg:col-span-5">
              {selectedLoginUser ? (
                !selectedLoginUser.hasPassword ? (
                  <form onSubmit={handleClaimAccount} className="space-y-3">
                    <div>
                      <div className="text-[11px] font-bold uppercase tracking-wide text-amber-800">
                        Activación de Primer Ingreso
                      </div>
                      <h4 className="text-sm font-bold text-slate-900">
                        {AREA_BY_ID[selectedLoginUser.primaryArea]?.label}
                      </h4>
                      <p className="mt-0.5 text-xs text-slate-600">
                        Usuario <span className="font-mono font-semibold">@{selectedLoginUser.username}</span> aún no tiene clave personal. Defina su nombre y clave para comenzar.
                      </p>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700">
                        Nombre Completo del Responsable
                      </label>
                      <input
                        type="text"
                        required
                        value={claimFullName}
                        onChange={(e) => setClaimFullName(e.target.value)}
                        className="mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-900 focus:border-sky-600 focus:outline-none"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700">
                        Nueva Clave Personal (mín. 4 caracteres)
                      </label>
                      <input
                        type="password"
                        required
                        minLength={4}
                        value={claimPassword}
                        onChange={(e) => setClaimPassword(e.target.value)}
                        placeholder="Cree su clave secreta"
                        className="mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-900 focus:border-sky-600 focus:outline-none"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700">
                        Confirmar Clave Personal
                      </label>
                      <input
                        type="password"
                        required
                        minLength={4}
                        value={claimConfirm}
                        onChange={(e) => setClaimConfirm(e.target.value)}
                        placeholder="Repita su clave"
                        className="mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-900 focus:border-sky-600 focus:outline-none"
                      />
                    </div>

                    {authError && (
                      <div className="rounded border border-rose-200 bg-rose-50 px-2.5 py-1.5 text-xs font-medium text-rose-800">
                        {authError}
                      </div>
                    )}

                    <button
                      type="submit"
                      disabled={authSubmitting}
                      className="inline-flex w-full items-center justify-center gap-1.5 rounded-md bg-slate-900 px-3 py-2 text-xs font-bold text-white hover:bg-slate-800 disabled:opacity-60"
                    >
                      <UserCheck className="h-3.5 w-3.5" />
                      <span>
                        {authSubmitting
                          ? 'Activando...'
                          : 'Activar Usuario e Ingresar en Línea'}
                      </span>
                    </button>
                  </form>
                ) : (
                  <form onSubmit={handleLoginAccount} className="space-y-3">
                    <div>
                      <div className="text-[11px] font-bold uppercase tracking-wide text-sky-800">
                        Inicio de Sesión Protegido
                      </div>
                      <h4 className="text-sm font-bold text-slate-900">
                        {selectedLoginUser.fullName}
                      </h4>
                      <p className="mt-0.5 text-xs text-slate-600">
                        {AREA_BY_ID[selectedLoginUser.primaryArea]?.label} ·{' '}
                        <span className="font-mono">@{selectedLoginUser.username}</span>
                      </p>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700">
                        Clave Personal
                      </label>
                      <input
                        type="password"
                        required
                        value={loginPassword}
                        onChange={(e) => setLoginPassword(e.target.value)}
                        placeholder="Ingrese su clave personal"
                        className="mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-900 focus:border-sky-600 focus:outline-none"
                      />
                    </div>

                    {authError && (
                      <div className="rounded border border-rose-200 bg-rose-50 px-2.5 py-1.5 text-xs font-medium text-rose-800">
                        {authError}
                      </div>
                    )}

                    <button
                      type="submit"
                      disabled={authSubmitting}
                      className="inline-flex w-full items-center justify-center gap-1.5 rounded-md bg-sky-700 px-3 py-2 text-xs font-bold text-white hover:bg-sky-800 disabled:opacity-60"
                    >
                      <Lock className="h-3.5 w-3.5" />
                      <span>
                        {authSubmitting ? 'Verificando...' : 'Entrar a Mi Parte en Línea'}
                      </span>
                    </button>
                  </form>
                )
              ) : (
                <form onSubmit={handleLoginAccount} className="space-y-3">
                  <div>
                    <div className="text-[11px] font-bold uppercase tracking-wide text-slate-600">
                      Acceso Directo por Usuario
                    </div>
                    <h4 className="text-sm font-bold text-slate-900">
                      Seleccione una tarjeta a la izquierda o ingrese su usuario
                    </h4>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700">
                      Usuario de Área
                    </label>
                    <input
                      type="text"
                      value={loginUsernameInput}
                      onChange={(e) => setLoginUsernameInput(e.target.value)}
                      placeholder="Ej. planificacion.sgm, procura.sgm, siaho.sgm"
                      className="mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-900 focus:border-sky-600 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700">
                      Clave Personal
                    </label>
                    <input
                      type="password"
                      value={loginPassword}
                      onChange={(e) => setLoginPassword(e.target.value)}
                      placeholder="Ingrese su clave personal"
                      className="mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-900 focus:border-sky-600 focus:outline-none"
                    />
                  </div>
                  {authError && (
                    <div className="rounded border border-rose-200 bg-rose-50 px-2.5 py-1.5 text-xs font-medium text-rose-800">
                      {authError}
                    </div>
                  )}
                  <button
                    type="submit"
                    disabled={authSubmitting}
                    className="inline-flex w-full items-center justify-center gap-1.5 rounded-md bg-slate-900 px-3 py-2 text-xs font-bold text-white hover:bg-slate-800 disabled:opacity-60"
                  >
                    <Lock className="h-3.5 w-3.5" />
                    <span>{authSubmitting ? 'Verificando...' : 'Ingresar'}</span>
                  </button>
                </form>
              )}
            </div>
          </div>
        </section>
      )}

      {/* Workspace Tabs */}
      <nav
        aria-label="Navegación de espacio por área"
        className="flex flex-wrap items-center gap-2 border-b border-slate-200 pb-2"
      >
        <button
          type="button"
          onClick={() => setActiveTab('mi_parte')}
          className={`rounded-md px-3 py-1.5 text-xs font-bold transition-colors ${
            activeTab === 'mi_parte'
              ? 'bg-slate-900 text-white'
              : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
          }`}
        >
          Mi Parte en Línea
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('tablero_vivo')}
          className={`rounded-md px-3 py-1.5 text-xs font-bold transition-colors ${
            activeTab === 'tablero_vivo'
              ? 'bg-slate-900 text-white'
              : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
          }`}
        >
          Tablero Multi-Área en Vivo ({records.length})
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('admin_cuentas')}
          className={`rounded-md px-3 py-1.5 text-xs font-bold transition-colors ${
            activeTab === 'admin_cuentas'
              ? 'bg-slate-900 text-white'
              : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
          }`}
        >
          Cuentas por Área y Enlaces ({users.length})
        </button>
      </nav>

      {/* TAB 1 & TAB 2 CONTENT */}
      {(activeTab === 'mi_parte' || activeTab === 'tablero_vivo') && (
        <div className="space-y-4">
          {/* Quick Module Links for Logged-in Area User */}
          {activeTab === 'mi_parte' && session && userLinkedModules.length > 0 && (
            <section className="rounded-xl border border-slate-200 bg-white p-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-xs font-bold text-slate-800">
                  Módulos Operativos Habilitados para tu Área ({AREA_BY_ID[session.user.primaryArea]?.shortLabel})
                </div>
                <span className="text-[11px] text-slate-500">
                  Acceso directo a sus herramientas SGM API 653
                </span>
              </div>
              <div className="mt-2.5 flex flex-wrap gap-2">
                {userLinkedModules.map((mod) => (
                  <button
                    key={mod.id}
                    type="button"
                    onClick={() => onOpenModule(mod.id)}
                    className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-slate-50 px-2.5 py-1.5 text-xs font-semibold text-slate-800 hover:border-sky-600 hover:bg-sky-50 hover:text-sky-900"
                  >
                    <span>{mod.label}</span>
                    <span className="text-[10px] text-slate-500">· {mod.areaShort}</span>
                    <ArrowUpRight className="h-3.5 w-3.5 text-sky-700" />
                  </button>
                ))}
              </div>
            </section>
          )}

          {/* Area KPI Strip on Multi-Area Live Board */}
          {activeTab === 'tablero_vivo' && (
            <section className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
              {areaMetrics.map(({ def, total, completed, review, hours }) => (
                <div
                  key={def.id}
                  className="rounded-xl border border-slate-200 bg-white p-3.5 tabular-nums"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-slate-900">{def.shortLabel}</span>
                    <span className="font-mono text-xs font-bold text-sky-700">
                      {total} partes · {hours.toFixed(1)} HH
                    </span>
                  </div>
                  <p className="mt-1 line-clamp-1 text-[11px] text-slate-500">{def.label}</p>
                  <div className="mt-2 flex items-center gap-3 text-[11px] font-semibold">
                    <span className="text-emerald-700">{completed} completados</span>
                    <span className="text-slate-300">·</span>
                    <span className={review > 0 ? 'text-rose-700' : 'text-slate-500'}>
                      {review} en revisión
                    </span>
                  </div>
                </div>
              ))}
            </section>
          )}

          {/* Toolbar: Search, Filters & Actions */}
          <section className="rounded-xl border border-slate-200 bg-white p-3.5">
            <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
              <div className="flex flex-1 flex-wrap items-center gap-2">
                <div className="relative min-w-[210px] flex-1 sm:max-w-xs">
                  <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                  <input
                    type="search"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Buscar por título, tanque, OT o responsable..."
                    className="w-full rounded-md border border-slate-300 bg-white py-1.5 pr-3 pl-8 text-xs text-slate-900 focus:border-sky-600 focus:outline-none"
                  />
                </div>

                <select
                  aria-label="Filtrar por área"
                  value={filterAreaId}
                  onChange={(e) => setFilterAreaId(e.target.value as AreaId | 'all')}
                  className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 focus:border-sky-600 focus:outline-none"
                >
                  <option value="all">Todas las áreas</option>
                  {AREA_DEFINITIONS.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.shortLabel}
                    </option>
                  ))}
                </select>

                <select
                  aria-label="Filtrar por estatus"
                  value={filterStatus}
                  onChange={(e) =>
                    setFilterStatus(e.target.value as AreaRecordStatus | 'all')
                  }
                  className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 focus:border-sky-600 focus:outline-none"
                >
                  <option value="all">Todos los estatus</option>
                  {RECORD_STATUS_OPTIONS.map((st) => (
                    <option key={st} value={st}>
                      {st}
                    </option>
                  ))}
                </select>

                {activeTab === 'mi_parte' && session && (
                  <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-semibold text-slate-700">
                    <input
                      type="checkbox"
                      checked={onlyMyRecords}
                      onChange={(e) => setOnlyMyRecords(e.target.checked)}
                      className="rounded border-slate-300"
                    />
                    <span>Solo mis registros</span>
                  </label>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => openCreateRecordModal()}
                  className="inline-flex items-center gap-1.5 rounded-md bg-slate-900 px-3 py-1.5 text-xs font-bold text-white hover:bg-slate-800"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>Nuevo Registro / Parte</span>
                </button>
                <button
                  type="button"
                  onClick={handleDownloadPdfReport}
                  className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 hover:border-sky-600 hover:text-sky-700"
                >
                  <FileText className="h-3.5 w-3.5 text-sky-700" />
                  <span>Generar Reporte PDF</span>
                </button>
                <button
                  type="button"
                  onClick={handleDownloadCsvReport}
                  className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 hover:border-emerald-600 hover:text-emerald-700"
                >
                  <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-700" />
                  <span>Exportar CSV</span>
                </button>
              </div>
            </div>
          </section>

          {/* Records List */}
          <section className="space-y-2.5">
            {filteredRecords.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-300 bg-white p-8 text-center">
                <p className="text-sm font-semibold text-slate-800">
                  No hay registros en línea que coincidan con los filtros actuales.
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  {session
                    ? 'Haga clic en "Nuevo Registro / Parte" para cargar su reporte personal en línea.'
                    : 'Inicie sesión con su usuario de área para registrar y editar sus actividades.'}
                </p>
              </div>
            ) : (
              filteredRecords.map((rec) => {
                const areaDef = AREA_BY_ID[rec.areaId];
                const editable = canEditRecord(rec);
                const deletable = canDeleteRecord(rec);
                const isExpanded = expandedRecordId === rec.id;

                return (
                  <article
                    key={rec.id}
                    className="rounded-xl border border-slate-200 bg-white p-4"
                  >
                    <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] font-bold">
                          <span className="uppercase tracking-wide text-sky-800">
                            {areaDef?.shortLabel ?? rec.areaId}
                          </span>
                          <span className="text-slate-300">·</span>
                          <span className={getStatusTextClass(rec.status)}>
                            {rec.status}
                          </span>
                          <span className="text-slate-300">·</span>
                          <span className="font-mono text-slate-700 tabular-nums">
                            {rec.dateYmd}
                          </span>
                          <span className="text-slate-300">·</span>
                          <span className="font-mono text-slate-700 tabular-nums">
                            {rec.tankRef}
                            {rec.otRef ? ` (${rec.otRef})` : ''}
                          </span>
                          <span className="text-slate-300">·</span>
                          <span className="font-mono text-slate-500 tabular-nums">
                            Rev. {rec.revision}
                          </span>
                        </div>

                        <h3 className="text-sm font-bold text-slate-900">
                          {rec.title}
                        </h3>

                        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-slate-600 tabular-nums">
                          <span>Tipo: {rec.activityType}</span>
                          <span className="text-slate-300">·</span>
                          <span>Autor: {rec.authorName}</span>
                          <span className="text-slate-300">·</span>
                          <span className="font-mono font-semibold text-slate-800">
                            Avance: {rec.progressPct}% · {rec.hoursSpent.toFixed(1)} HH
                          </span>
                        </div>
                      </div>

                      <div className="flex shrink-0 flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            const blob = generateAreaUserReportPdfBlob({
                              records: [rec],
                              areaTitle: areaDef?.label ?? rec.areaId,
                              generatedByName:
                                session?.user.fullName || rec.authorName,
                              generatedByRole:
                                session?.user.roleTitle || rec.authorRole,
                              filterSummary: `Registro individual ${rec.id}`,
                            });
                            const url = URL.createObjectURL(blob);
                            const a = document.createElement('a');
                            a.href = url;
                            a.download = `${rec.tankRef}-${rec.dateYmd}-${rec.id.slice(-6)}.pdf`;
                            document.body.appendChild(a);
                            a.click();
                            document.body.removeChild(a);
                            window.setTimeout(() => URL.revokeObjectURL(url), 1000);
                          }}
                          title="Descargar PDF de este registro"
                          className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 hover:border-sky-600 hover:text-sky-700"
                        >
                          <Download className="h-3.5 w-3.5" />
                          <span>PDF</span>
                        </button>

                        {editable && (
                          <button
                            type="button"
                            onClick={() => openEditRecordModal(rec)}
                            className="inline-flex items-center gap-1 rounded-md border border-sky-300 bg-sky-50 px-2.5 py-1 text-xs font-bold text-sky-900 hover:bg-sky-100"
                          >
                            <Edit3 className="h-3.5 w-3.5" />
                            <span>Editar</span>
                          </button>
                        )}

                        {deletable &&
                          (confirmDeleteId === rec.id ? (
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => handleConfirmDeleteRecord(rec.id)}
                                className="rounded-md bg-rose-700 px-2 py-1 text-xs font-bold text-white hover:bg-rose-800"
                              >
                                Confirmar
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(null)}
                                className="rounded-md border border-slate-300 bg-white px-2 py-1 text-xs font-semibold text-slate-700"
                              >
                                Cancelar
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(rec.id)}
                              title="Eliminar registro"
                              className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2 py-1 text-xs font-semibold text-slate-600 hover:border-rose-300 hover:text-rose-700"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          ))}
                      </div>
                    </div>

                    {rec.summary && (
                      <p className="mt-2.5 text-xs leading-relaxed text-slate-700">
                        {rec.summary}
                      </p>
                    )}

                    {(rec.findingsOrNotes || rec.correctiveActions) && (
                      <div className="mt-2.5 grid grid-cols-1 gap-2 rounded-lg border border-slate-200 bg-slate-50 p-2.5 text-xs sm:grid-cols-2">
                        {rec.findingsOrNotes && (
                          <div>
                            <span className="font-bold text-slate-800">
                              Observaciones / Hallazgos:{' '}
                            </span>
                            <span className="text-slate-700">{rec.findingsOrNotes}</span>
                          </div>
                        )}
                        {rec.correctiveActions && (
                          <div>
                            <span className="font-bold text-slate-800">
                              Acciones / Seguimiento:{' '}
                            </span>
                            <span className="text-slate-700">{rec.correctiveActions}</span>
                          </div>
                        )}
                      </div>
                    )}

                    <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2 text-[11px] text-slate-500">
                      <span>
                        Última edición por <strong>{rec.updatedByName}</strong> ·{' '}
                        {new Date(rec.updatedAtIso).toLocaleString('es-VE')}
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          setExpandedRecordId((curr) => (curr === rec.id ? null : rec.id))
                        }
                        className="inline-flex items-center gap-1 font-semibold text-sky-700 hover:text-sky-900"
                      >
                        <Clock className="h-3 w-3" />
                        <span>
                          {isExpanded
                            ? 'Ocultar historial'
                            : `Historial de ediciones (${rec.editHistory.length})`}
                        </span>
                      </button>
                    </div>

                    {isExpanded && (
                      <div className="mt-2 space-y-1.5 rounded-lg border border-slate-200 bg-slate-50 p-2.5 text-[11px]">
                        {rec.editHistory.map((ev, idx) => (
                          <div
                            key={`${rec.id}-hist-${idx}`}
                            className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200/70 pb-1 last:border-b-0 last:pb-0"
                          >
                            <span className="font-medium text-slate-800">
                              {ev.editorName}: {ev.summary}
                            </span>
                            <span className="font-mono text-slate-500">
                              {new Date(ev.editedAtIso).toLocaleString('es-VE')}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </article>
                );
              })
            )}
          </section>
        </div>
      )}

      {/* TAB 3: ACCOUNT DIRECTORY, DIRECT LINKS & ADMIN CREATION */}
      {activeTab === 'admin_cuentas' && (
        <div className="space-y-4">
          <section className="rounded-xl border border-slate-200 bg-white p-4">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  Directorio de Usuarios por Área y Acceso Remoto
                </h3>
                <p className="text-xs text-slate-600">
                  Copie el enlace directo de cualquier área para abrir su ingreso personal en teléfonos o computadoras externas.
                </p>
              </div>
              {session?.user.isAdmin && (
                <button
                  type="button"
                  onClick={() => {
                    setNewUserError(null);
                    setIsNewUserModalOpen(true);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-md bg-slate-900 px-3 py-1.5 text-xs font-bold text-white hover:bg-slate-800"
                >
                  <UserPlus className="h-3.5 w-3.5" />
                  <span>Abrir Nuevo Usuario de Área</span>
                </button>
              )}
            </div>

            <div className="mt-3 overflow-x-auto">
              <table className="w-full min-w-[700px] border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 text-[11px] font-bold uppercase text-slate-500">
                    <th className="py-2 pr-3">Responsable / Usuario</th>
                    <th className="py-2 pr-3">Área Principal y Permisos</th>
                    <th className="py-2 pr-3">Estado</th>
                    <th className="py-2 text-right">Enlace Directo / Gestión</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {users.map((u) => {
                    const isOnline = presence.some((p) => p.userId === u.id);
                    return (
                      <tr key={u.id} className="align-top">
                        <td className="py-2.5 pr-3">
                          <div className="font-bold text-slate-900">{u.fullName}</div>
                          <div className="text-[11px] text-slate-600">
                            <span className="font-mono">@{u.username}</span> · {u.roleTitle}
                          </div>
                        </td>
                        <td className="py-2.5 pr-3">
                          <div className="font-semibold text-sky-800">
                            {AREA_BY_ID[u.primaryArea]?.label}
                          </div>
                          <div className="text-[11px] text-slate-500">
                            Puede editar:{' '}
                            {u.allowedAreas
                              .map((a) => AREA_BY_ID[a]?.shortLabel ?? a)
                              .join(', ')}
                          </div>
                        </td>
                        <td className="py-2.5 pr-3">
                          <div className="space-y-0.5 text-[11px] font-semibold">
                            <div
                              className={
                                u.active ? 'text-emerald-700' : 'text-rose-700'
                              }
                            >
                              {u.active ? 'Cuenta Activa' : 'Suspendida'}
                              {u.isAdmin ? ' · Admin' : ''}
                            </div>
                            <div className="text-slate-500">
                              {u.hasPassword ? 'Clave configurada' : 'Pendiente activar'} ·{' '}
                              {isOnline ? 'En línea' : 'Desconectado'}
                            </div>
                          </div>
                        </td>
                        <td className="py-2.5 text-right">
                          <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={() => handleCopyDirectUserLink(u)}
                              className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:border-sky-600 hover:text-sky-700"
                            >
                              {copiedUserId === u.id ? (
                                <>
                                  <Check className="h-3 w-3 text-emerald-600" />
                                  <span>Enlace copiado</span>
                                </>
                              ) : (
                                <>
                                  <Copy className="h-3 w-3" />
                                  <span>Copiar enlace</span>
                                </>
                              )}
                            </button>

                            {session?.user.isAdmin && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => handleResetUserPassword(u)}
                                  className="rounded-md border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:border-amber-500 hover:text-amber-800"
                                >
                                  Reiniciar clave
                                </button>
                                {u.id !== 'PER-001' && (
                                  <button
                                    type="button"
                                    onClick={() => handleToggleUserActive(u)}
                                    className="rounded-md border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:border-rose-400 hover:text-rose-700"
                                  >
                                    {u.active ? 'Suspender' : 'Reactivar'}
                                  </button>
                                )}
                              </>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>

          {/* Live Presence Card */}
          <section className="rounded-xl border border-slate-200 bg-white p-4">
            <div className="flex items-center gap-2 text-xs font-bold text-slate-900">
              <Users className="h-4 w-4 text-sky-700" />
              <span>Sesiones Conectadas en Tiempo Real ({presence.length})</span>
            </div>
            {presence.length === 0 ? (
              <p className="mt-2 text-xs text-slate-500">
                No hay otros dispositivos conectados en este momento.
              </p>
            ) : (
              <div className="mt-2.5 grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
                {presence.map((cli) => (
                  <div
                    key={cli.clientId}
                    className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs"
                  >
                    <div className="font-bold text-slate-900">{cli.userName}</div>
                    <div className="text-[11px] text-slate-600">
                      Área: {AREA_BY_ID[cli.areaLabel as AreaId]?.shortLabel ?? cli.areaLabel} ·{' '}
                      {cli.deviceType}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}

      {/* CREATE / EDIT AREA RECORD MODAL */}
      {isEditorOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-3 sm:p-5"
          role="dialog"
          aria-modal="true"
          aria-label={editingRecord ? 'Editar registro de área' : 'Nuevo registro de área'}
        >
          <div className="flex max-h-[92vh] w-full max-w-2xl flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl">
            <div className="flex items-center justify-between gap-3 border-b border-slate-200 px-4 py-3 sm:px-5">
              <div>
                <h3 className="text-sm font-bold text-slate-900 sm:text-base">
                  {editingRecord
                    ? `Editar Parte · Rev. ${editingRecord.revision}`
                    : 'Registrar Actividad o Reporte en Línea'}
                </h3>
                <p className="text-xs text-slate-500">
                  Se guardará en el servidor y se sincronizará al instante para todo el equipo.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsEditorOpen(false)}
                className="sgm-close-btn"
                aria-label="Cerrar formulario"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form
              onSubmit={handleSaveRecord}
              className="flex-1 space-y-3 overflow-y-auto p-4 text-xs sm:p-5"
            >
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="block font-semibold text-slate-700">
                    Área Operativa
                  </label>
                  <select
                    disabled={Boolean(editingRecord)}
                    value={formAreaId}
                    onChange={(e) => {
                      const nextArea = e.target.value as AreaId;
                      setFormAreaId(nextArea);
                      setFormActivityType(
                        AREA_BY_ID[nextArea]?.defaultActivityTypes[0] ?? formActivityType
                      );
                    }}
                    className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-900 disabled:bg-slate-100"
                  >
                    {(allowedAreasForUser.length > 0 ? allowedAreasForUser : AREA_DEFINITIONS).map(
                      (a) => (
                        <option key={a.id} value={a.id}>
                          {a.label}
                        </option>
                      )
                    )}
                  </select>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700">
                    Tipo de Actividad / Reporte
                  </label>
                  <input
                    type="text"
                    value={formActivityType}
                    onChange={(e) => setFormActivityType(e.target.value)}
                    list="area-activity-type-presets"
                    className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900"
                  />
                  <datalist id="area-activity-type-presets">
                    {(AREA_BY_ID[formAreaId]?.defaultActivityTypes ?? []).map((preset) => (
                      <option key={preset} value={preset} />
                    ))}
                  </datalist>
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700">
                  Título de la Actividad o Reporte
                </label>
                <input
                  type="text"
                  required
                  value={formTitle}
                  onChange={(e) => setFormTitle(e.target.value)}
                  placeholder="Ej. Actualización de requisición de electrodos E7018 o Inspección diaria SIAHO T-23-01"
                  className="mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-900"
                />
              </div>

              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <div>
                  <label className="block font-semibold text-slate-700">Tanque / Frente</label>
                  <select
                    value={formTankRef}
                    onChange={(e) => setFormTankRef(e.target.value)}
                    className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2 py-1.5 text-xs text-slate-900"
                  >
                    {TANK_REF_OPTIONS.map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700">OT / Código Ref.</label>
                  <input
                    type="text"
                    value={formOtRef}
                    onChange={(e) => setFormOtRef(e.target.value)}
                    list="sgm-ot-ref-datalist"
                    placeholder="Ej. OT-T2303-01"
                    className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2 py-1.5 text-xs text-slate-900"
                  />
                  <datalist id="sgm-ot-ref-datalist">
                    {workOrders.slice(0, 60).map((wo) => (
                      <option key={wo.otCode} value={wo.otCode}>
                        {wo.name}
                      </option>
                    ))}
                  </datalist>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700">Fecha</label>
                  <input
                    type="date"
                    required
                    value={formDateYmd}
                    onChange={(e) => setFormDateYmd(e.target.value)}
                    className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2 py-1.5 text-xs text-slate-900"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700">Estatus</label>
                  <select
                    value={formStatus}
                    onChange={(e) => setFormStatus(e.target.value as AreaRecordStatus)}
                    className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2 py-1.5 text-xs font-semibold text-slate-900"
                  >
                    {RECORD_STATUS_OPTIONS.map((st) => (
                      <option key={st} value={st}>
                        {st}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700">
                    Avance Reportado (%)
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    value={formProgressPct}
                    onChange={(e) => setFormProgressPct(e.target.value)}
                    className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs tabular-nums text-slate-900"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700">
                    Horas Invertidas (HH)
                  </label>
                  <input
                    type="number"
                    min={0}
                    step="0.5"
                    value={formHoursSpent}
                    onChange={(e) => setFormHoursSpent(e.target.value)}
                    className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs tabular-nums text-slate-900"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700">
                  Resumen Técnico de Actividades / Entregables
                </label>
                <textarea
                  rows={3}
                  value={formSummary}
                  onChange={(e) => setFormSummary(e.target.value)}
                  placeholder="Describa las labores ejecutadas, avances, cantidades o solicitudes del área..."
                  className="mt-1 w-full rounded-md border border-slate-300 bg-white p-2.5 text-xs text-slate-900"
                />
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="block font-semibold text-slate-700">
                    Hallazgos / Observaciones
                  </label>
                  <textarea
                    rows={2}
                    value={formFindings}
                    onChange={(e) => setFormFindings(e.target.value)}
                    placeholder="Novedades de campo, stock, permisos o desviaciones..."
                    className="mt-1 w-full rounded-md border border-slate-300 bg-white p-2 text-xs text-slate-900"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700">
                    Acciones Correctivas / Próximo Paso
                  </label>
                  <textarea
                    rows={2}
                    value={formActions}
                    onChange={(e) => setFormActions(e.target.value)}
                    placeholder="Compromisos, reposiciones o seguimiento requerido..."
                    className="mt-1 w-full rounded-md border border-slate-300 bg-white p-2 text-xs text-slate-900"
                  />
                </div>
              </div>

              {editingRecord && (
                <div>
                  <label className="block font-semibold text-slate-700">
                    Motivo o Nota de Esta Edición (para bitácora)
                  </label>
                  <input
                    type="text"
                    value={formEditSummary}
                    onChange={(e) => setFormEditSummary(e.target.value)}
                    placeholder="Ej. Actualizado avance de saneamiento y horas finales"
                    className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900"
                  />
                </div>
              )}

              {formError && (
                <div className="rounded border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-800">
                  {formError}
                </div>
              )}

              <div className="flex items-center justify-end gap-2 border-t border-slate-200 pt-3">
                <button
                  type="button"
                  onClick={() => setIsEditorOpen(false)}
                  className="rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={formSaving}
                  className="inline-flex items-center gap-1.5 rounded-md bg-slate-900 px-4 py-1.5 text-xs font-bold text-white hover:bg-slate-800 disabled:opacity-60"
                >
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  <span>
                    {formSaving
                      ? 'Guardando...'
                      : editingRecord
                        ? 'Guardar Cambios en Línea'
                        : 'Publicar Parte en Línea'}
                  </span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ADMIN: CREATE NEW AREA USER MODAL */}
      {isNewUserModalOpen && session?.user.isAdmin && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-3 sm:p-5"
          role="dialog"
          aria-modal="true"
          aria-label="Abrir nuevo usuario por área"
        >
          <div className="flex max-h-[92vh] w-full max-w-lg flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl">
            <div className="flex items-center justify-between gap-3 border-b border-slate-200 px-4 py-3 sm:px-5">
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  Abrir Nuevo Usuario de Área
                </h3>
                <p className="text-xs text-slate-500">
                  Si deja la clave inicial en blanco, el encargado definirá su clave personal al entrar por primera vez.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsNewUserModalOpen(false)}
                className="sgm-close-btn"
                aria-label="Cerrar modal"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form
              onSubmit={handleCreateAdminUser}
              className="flex-1 space-y-3 overflow-y-auto p-4 text-xs sm:p-5"
            >
              <div>
                <label className="block font-semibold text-slate-700">
                  Nombre Completo del Responsable
                </label>
                <input
                  type="text"
                  required
                  value={newUserFullName}
                  onChange={(e) => setNewUserFullName(e.target.value)}
                  placeholder="Ej. Ing. María González"
                  className="mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-900"
                />
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="block font-semibold text-slate-700">
                    Usuario de Acceso
                  </label>
                  <input
                    type="text"
                    required
                    value={newUserUsername}
                    onChange={(e) => setNewUserUsername(e.target.value)}
                    placeholder="ej. maria.procura"
                    className="mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-1.5 font-mono text-xs text-slate-900"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700">
                    Cargo / Rol en Campaña
                  </label>
                  <input
                    type="text"
                    value={newUserRoleTitle}
                    onChange={(e) => setNewUserRoleTitle(e.target.value)}
                    placeholder="Ej. Analista de Procura"
                    className="mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-900"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700">
                  Área Principal Asignada
                </label>
                <select
                  value={newUserPrimaryArea}
                  onChange={(e) => {
                    const nextArea = e.target.value as AreaId;
                    setNewUserPrimaryArea(nextArea);
                    setNewUserAllowedAreas((prev) =>
                      prev.includes(nextArea) ? prev : [...prev, nextArea]
                    );
                  }}
                  className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-900"
                >
                  {AREA_DEFINITIONS.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <span className="block font-semibold text-slate-700">
                  Áreas con Permiso de Registro y Edición
                </span>
                <div className="mt-1.5 grid grid-cols-2 gap-1.5">
                  {AREA_DEFINITIONS.map((a) => {
                    const checked =
                      newUserIsAdmin ||
                      a.id === newUserPrimaryArea ||
                      newUserAllowedAreas.includes(a.id);
                    return (
                      <label
                        key={a.id}
                        className="inline-flex cursor-pointer items-center gap-1.5 rounded border border-slate-200 bg-slate-50 px-2 py-1 text-[11px] font-medium text-slate-800"
                      >
                        <input
                          type="checkbox"
                          disabled={newUserIsAdmin || a.id === newUserPrimaryArea}
                          checked={checked}
                          onChange={(e) => {
                            if (e.target.checked) {
                              setNewUserAllowedAreas((prev) =>
                                prev.includes(a.id) ? prev : [...prev, a.id]
                              );
                            } else {
                              setNewUserAllowedAreas((prev) =>
                                prev.filter((item) => item !== a.id)
                              );
                            }
                          }}
                        />
                        <span>{a.shortLabel}</span>
                      </label>
                    );
                  })}
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700">
                  Clave Inicial Opcional (dejar vacío para auto-activación personal)
                </label>
                <input
                  type="password"
                  value={newUserInitialPassword}
                  onChange={(e) => setNewUserInitialPassword(e.target.value)}
                  placeholder="Opcional (mín. 4 caracteres)"
                  className="mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-900"
                />
              </div>

              <label className="inline-flex cursor-pointer items-center gap-2 rounded-md border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-800">
                <input
                  type="checkbox"
                  checked={newUserIsAdmin}
                  onChange={(e) => setNewUserIsAdmin(e.target.checked)}
                />
                <Shield className="h-3.5 w-3.5 text-sky-700" />
                <span>Otorgar permisos de Administrador de Cuentas</span>
              </label>

              {newUserError && (
                <div className="rounded border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-800">
                  {newUserError}
                </div>
              )}

              <div className="flex items-center justify-end gap-2 border-t border-slate-200 pt-3">
                <button
                  type="button"
                  onClick={() => setIsNewUserModalOpen(false)}
                  className="rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={newUserSaving}
                  className="inline-flex items-center gap-1.5 rounded-md bg-slate-900 px-4 py-1.5 text-xs font-bold text-white hover:bg-slate-800 disabled:opacity-60"
                >
                  <UserPlus className="h-3.5 w-3.5" />
                  <span>{newUserSaving ? 'Creando...' : 'Crear Cuenta de Área'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
