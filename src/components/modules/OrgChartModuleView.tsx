import { FormEvent, useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  Download,
  Edit3,
  Eye,
  HeartPulse,
  IdCard,
  Network,
  Phone,
  QrCode,
  ShieldCheck,
  Trash2,
  UserPlus,
  Users,
} from 'lucide-react';
import { INSTITUTIONAL_META, TankId } from '../../data/activitiesData';
import {
  ORG_CHART_IMAGE_PATH,
  ORG_CHART_NODES,
  ORG_CHART_NODE_BY_ID,
  ORG_CHART_TITLE,
  OrgChartNodeDefinition,
  OrgChartRoleId,
  inferOrgRoleIdFromMember,
} from '../../data/orgChartData';
import {
  BloodType,
  MedicalAptitude,
  PERSONNEL_LEVELS,
  PersonnelLevel,
  PersonnelMember,
  SPECIALTY_NAMES,
} from '../../types/personnel';
import { generateOrgChartPdfBlob } from '../../utils/orgChartPdf';
import { OfficialLogo } from '../OfficialLogo';
import { MemberQrBadgeModal } from './QrAttendanceModals';

interface OrgChartModuleViewProps {
  roster: PersonnelMember[];
  onAddMember: (member: PersonnelMember) => void;
  onUpdateMember: (member: PersonnelMember) => void;
  onDeleteMember: (id: string) => void;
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

function isMemberPersonalDataComplete(m: PersonnelMember): boolean {
  const nameOk = Boolean(m.fullName.trim());
  const idOk = Boolean(m.nationalId.trim()) && m.nationalId.trim() !== 'Por Registrar';
  const phoneOk = Boolean(m.phone.trim()) && m.phone.trim() !== 'Por Registrar';
  return nameOk && idOk && phoneOk;
}

export function OrgChartModuleView({
  roster,
  onAddMember,
  onUpdateMember,
  onDeleteMember,
}: OrgChartModuleViewProps) {
  const [selectedRoleId, setSelectedRoleId] = useState<OrgChartRoleId>('ORG-ING-RESIDENTE');
  const [selectedMemberId, setSelectedMemberId] = useState<string | null>(null);
  const [isCreatingNewInRole, setIsCreatingNewInRole] = useState<boolean>(false);
  const [showOriginalImage, setShowOriginalImage] = useState<boolean>(false);
  const [qrMember, setQrMember] = useState<PersonnelMember | null>(null);
  const [feedback, setFeedback] = useState<{ kind: 'success' | 'error'; text: string } | null>(
    null
  );

  const editorSectionRef = useRef<HTMLElement>(null);

  // Map roster members to org chart role IDs
  const membersByRole = useMemo(() => {
    const map = new Map<OrgChartRoleId, PersonnelMember[]>();
    ORG_CHART_NODES.forEach((n) => map.set(n.id, []));
    roster.forEach((m) => {
      const roleId = m.orgRoleId ?? inferOrgRoleIdFromMember(m);
      const list = map.get(roleId) ?? [];
      list.push(m);
      map.set(roleId, list);
    });
    return map;
  }, [roster]);

  const selectedNode = ORG_CHART_NODE_BY_ID[selectedRoleId];
  const roleMembers = useMemo(
    () => membersByRole.get(selectedRoleId) ?? [],
    [membersByRole, selectedRoleId]
  );

  // Determine active member being edited
  const activeMember = useMemo(() => {
    if (isCreatingNewInRole) return null;
    if (selectedMemberId) {
      const found = roleMembers.find((m) => m.id === selectedMemberId);
      if (found) return found;
    }
    return roleMembers[0] ?? null;
  }, [isCreatingNewInRole, roleMembers, selectedMemberId]);

  // Form state for Personal Data of the selected Org Chart Member
  const [fullName, setFullName] = useState<string>('');
  const [nationalId, setNationalId] = useState<string>('');
  const [phone, setPhone] = useState<string>('');
  const [email, setEmail] = useState<string>('');
  const [address, setAddress] = useState<string>('');
  const [birthDate, setBirthDate] = useState<string>('');
  const [bloodType, setBloodType] = useState<BloodType>('O+');
  const [emergencyContactName, setEmergencyContactName] = useState<string>('');
  const [emergencyContactPhone, setEmergencyContactPhone] = useState<string>('');
  const [especialidad, setEspecialidad] = useState<string>(selectedNode.defaultSpecialty);
  const [level, setLevel] = useState<PersonnelLevel>(selectedNode.defaultLevel);
  const [cargoEspecifico, setCargoEspecifico] = useState<string>(selectedNode.defaultCargo);
  const [certificationCode, setCertificationCode] = useState<string>('');
  const [assignedTank, setAssignedTank] = useState<'Multitanque (8 Activos)' | TankId>(
    'Multitanque (8 Activos)'
  );
  const [turno, setTurno] = useState<
    'Diurno (07:00-15:00)' | 'Mixto / Rotativo' | 'Permanencia Obra'
  >('Diurno (07:00-15:00)');
  const [hireDate, setHireDate] = useState<string>(INSTITUTIONAL_META.inicioCampana);
  const [aptitude, setAptitude] = useState<MedicalAptitude>('Apto SIAHO Vigente');
  const [notes, setNotes] = useState<string>('');

  // Sync form fields whenever selectedNode / activeMember changes
  useEffect(() => {
    const node = ORG_CHART_NODE_BY_ID[selectedRoleId];
    if (activeMember) {
      setFullName(activeMember.fullName);
      setNationalId(
        activeMember.nationalId === 'Por Registrar' ? '' : activeMember.nationalId
      );
      setPhone(activeMember.phone === 'Por Registrar' ? '' : activeMember.phone);
      setEmail(activeMember.email === 'Por Registrar' ? '' : activeMember.email);
      setAddress(activeMember.address);
      setBirthDate(activeMember.birthDate);
      setBloodType(activeMember.bloodType);
      setEmergencyContactName(
        activeMember.emergencyContactName === 'Por Registrar'
          ? ''
          : activeMember.emergencyContactName
      );
      setEmergencyContactPhone(
        activeMember.emergencyContactPhone === 'Por Registrar'
          ? ''
          : activeMember.emergencyContactPhone
      );
      setEspecialidad(activeMember.especialidad);
      setLevel(activeMember.level);
      setCargoEspecifico(activeMember.cargoEspecifico || node.defaultCargo);
      setCertificationCode(activeMember.certificationCode);
      setAssignedTank(activeMember.assignedTank);
      setTurno(activeMember.turno);
      setHireDate(activeMember.hireDate || INSTITUTIONAL_META.inicioCampana);
      setAptitude(activeMember.aptitude);
      setNotes(activeMember.notes);
    } else {
      setFullName('');
      setNationalId('');
      setPhone('');
      setEmail('');
      setAddress('');
      setBirthDate('');
      setBloodType('O+');
      setEmergencyContactName('');
      setEmergencyContactPhone('');
      setEspecialidad(node.defaultSpecialty);
      setLevel(node.defaultLevel);
      setCargoEspecifico(node.defaultCargo);
      setCertificationCode('');
      setAssignedTank('Multitanque (8 Activos)');
      setTurno('Diurno (07:00-15:00)');
      setHireDate(new Date().toISOString().slice(0, 10));
      setAptitude('Apto SIAHO Vigente');
      setNotes('');
    }
  }, [selectedRoleId, activeMember]);

  const orgStats = useMemo(() => {
    const coveredRoles = ORG_CHART_NODES.filter(
      (n) => (membersByRole.get(n.id)?.length ?? 0) > 0
    ).length;
    const completedProfiles = roster.filter(isMemberPersonalDataComplete).length;
    return {
      coveredRoles,
      totalRoles: ORG_CHART_NODES.length,
      totalMembers: roster.length,
      completedProfiles,
    };
  }, [membersByRole, roster]);

  const handleSelectRole = (
    roleId: OrgChartRoleId,
    options?: { createNew?: boolean; memberId?: string; scrollToEditor?: boolean }
  ) => {
    setSelectedRoleId(roleId);
    setFeedback(null);
    if (options?.createNew) {
      setIsCreatingNewInRole(true);
      setSelectedMemberId(null);
    } else {
      setIsCreatingNewInRole(false);
      const list = membersByRole.get(roleId) ?? [];
      setSelectedMemberId(options?.memberId ?? list[0]?.id ?? null);
    }
    if (options?.scrollToEditor) {
      window.setTimeout(() => {
        editorSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 60);
    }
  };

  const handleSavePersonalData = (e: FormEvent) => {
    e.preventDefault();
    setFeedback(null);

    if (!fullName.trim()) {
      setFeedback({
        kind: 'error',
        text: 'Ingrese el nombre y apellido completo del integrante.',
      });
      return;
    }
    if (!nationalId.trim()) {
      setFeedback({
        kind: 'error',
        text: 'Ingrese el número de cédula o documento de identidad.',
      });
      return;
    }

    const record: PersonnelMember = {
      id: activeMember?.id ?? `PER-${String(Date.now()).slice(-5)}`,
      fullName: fullName.trim(),
      nationalId: nationalId.trim(),
      phone: phone.trim() || 'Por Registrar',
      email: email.trim() || 'Por Registrar',
      address: address.trim() || 'Sede Operativa Inversora La Experta B.G., C.A.',
      birthDate,
      bloodType,
      emergencyContactName: emergencyContactName.trim() || 'Por Registrar',
      emergencyContactPhone: emergencyContactPhone.trim() || 'Por Registrar',
      especialidad,
      level,
      orgRoleId: selectedRoleId,
      cargoEspecifico: cargoEspecifico.trim() || selectedNode.defaultCargo,
      certificationCode: certificationCode.trim(),
      assignedTank,
      turno,
      hireDate: hireDate || INSTITUTIONAL_META.inicioCampana,
      aptitude,
      notes: notes.trim(),
      createdAt: activeMember?.createdAt ?? new Date().toISOString(),
    };

    if (activeMember) {
      onUpdateMember(record);
      setFeedback({
        kind: 'success',
        text: `Datos personales actualizados para "${record.fullName}" en el cargo ${selectedNode.title}.`,
      });
    } else {
      onAddMember(record);
      setIsCreatingNewInRole(false);
      setSelectedMemberId(record.id);
      setFeedback({
        kind: 'success',
        text: `"${record.fullName}" registrado en el organigrama (${selectedNode.title}) y sincronizado con la nómina y carnets QR.`,
      });
    }
  };

  const handleDownloadOrgPdf = () => {
    const blob = generateOrgChartPdfBlob(roster);
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Estructura_Organizacional_Mantenimiento_Tanque_${new Date().toISOString().slice(0, 10)}.pdf`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 3000);
  };

  const renderOrgBox = (
    node: OrgChartNodeDefinition,
    variant: 'root' | 'staff' | 'branch' | 'sub'
  ) => {
    const members = membersByRole.get(node.id) ?? [];
    const isSelected = selectedRoleId === node.id;
    const isCovered = members.length > 0;
    const completeCount = members.filter(isMemberPersonalDataComplete).length;

    const variantBase =
      variant === 'root'
        ? 'border-sky-800 bg-sky-50/90'
        : variant === 'staff'
          ? 'border-slate-700 bg-sky-50/40'
          : variant === 'branch'
            ? 'border-slate-700 bg-slate-50'
            : 'border-slate-300 bg-white';

    return (
      <div
        role="button"
        tabIndex={0}
        onClick={() => handleSelectRole(node.id, { scrollToEditor: true })}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            handleSelectRole(node.id, { scrollToEditor: true });
          }
        }}
        className={`group cursor-pointer rounded-md border px-2.5 py-2 text-left transition-all ${variantBase} ${
          isSelected
            ? 'ring-2 ring-sky-600 ring-offset-1 shadow-sm'
            : 'hover:border-sky-600 hover:bg-sky-50/60'
        }`}
      >
        <div className="flex items-start justify-between gap-1.5">
          <div className="text-[11px] font-bold leading-tight text-slate-900">
            {node.title}
          </div>
          <span className="shrink-0 font-mono text-[10px] font-bold text-slate-500">
            {members.length > 0 ? `${members.length}` : '0'}
          </span>
        </div>

        <div className="mt-1.5 space-y-0.5 border-t border-slate-200/80 pt-1.5 text-[11px]">
          {!isCovered ? (
            <div className="font-medium text-amber-800">
              Vacante — Clic para ingresar datos
            </div>
          ) : (
            members.slice(0, 2).map((m) => (
              <div key={m.id} className="truncate font-semibold text-sky-900">
                {m.fullName}
                {m.nationalId && m.nationalId !== 'Por Registrar' ? (
                  <span className="ml-1 font-mono text-[10px] font-normal text-slate-600">
                    ({m.nationalId})
                  </span>
                ) : null}
              </div>
            ))
          )}
          {members.length > 2 && (
            <div className="text-[10px] font-semibold text-slate-600">
              +{members.length - 2} integrante(s) más
            </div>
          )}
        </div>

        <div className="mt-1.5 flex items-center justify-between gap-1 text-[10px]">
          <span
            className={`font-semibold ${
              completeCount > 0
                ? 'text-emerald-700'
                : isCovered
                  ? 'text-amber-700'
                  : 'text-slate-500'
            }`}
          >
            {completeCount > 0
              ? 'Ficha completa'
              : isCovered
                ? 'Completar C.I. / Tel.'
                : 'Sin registrar'}
          </span>

          <span className="inline-flex items-center gap-0.5 font-semibold text-sky-700 group-hover:underline">
            <Edit3 className="h-2.5 w-2.5" />
            {isCovered ? 'Datos' : 'Ingresar'}
          </span>
        </div>
      </div>
    );
  };

  return (
    <div className="min-w-0 space-y-4">
      {/* Top Banner + KPIs + Actions */}
      <section className="sgm-card p-4 sm:p-5">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex min-w-0 items-start gap-3 sm:items-center">
            <OfficialLogo className="h-11 w-auto" frameClassName="px-1.5 py-0.5" />
            <div className="min-w-0 space-y-0.5">
              <div className="text-[11px] font-bold uppercase tracking-wider text-rose-900">
                {INSTITUTIONAL_META.empresa} · {INSTITUTIONAL_META.rif}
              </div>
              <h3 className="text-sm font-bold tracking-tight text-slate-900 underline decoration-slate-400 underline-offset-4 sm:text-base">
                {ORG_CHART_TITLE}
              </h3>
              <p className="text-xs text-slate-600">
                Organigrama jerárquico integrado al SGM API 653. Seleccione cualquier cargo para
                introducir o actualizar los datos personales de cada integrante.
              </p>
            </div>
          </div>

          <div className="flex shrink-0 flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setShowOriginalImage((prev) => !prev)}
              className="sgm-btn-secondary"
            >
              <Eye className="h-3.5 w-3.5 text-sky-700" />
              {showOriginalImage ? 'Ocultar Plano Original' : 'Ver Plano Original'}
            </button>

            <button
              type="button"
              onClick={handleDownloadOrgPdf}
              className="sgm-btn-primary"
            >
              <Download className="h-3.5 w-3.5" />
              Exportar Organigrama PDF
            </button>
          </div>
        </div>

        {/* Summary Metrics Strip */}
        <div className="mt-4 grid grid-cols-2 gap-3 border-t border-slate-200 pt-3 sm:grid-cols-4">
          <div>
            <div className="text-[11px] font-medium text-slate-500">Cargos del Organigrama</div>
            <div className="mt-0.5 font-mono text-lg font-bold text-slate-900 tabular-nums">
              {orgStats.totalRoles} Posiciones
            </div>
          </div>
          <div>
            <div className="text-[11px] font-medium text-slate-500">Cargos Cubiertos</div>
            <div className="mt-0.5 font-mono text-lg font-bold text-sky-700 tabular-nums">
              {orgStats.coveredRoles} / {orgStats.totalRoles}
            </div>
          </div>
          <div>
            <div className="text-[11px] font-medium text-slate-500">Integrantes Asignados</div>
            <div className="mt-0.5 font-mono text-lg font-bold text-slate-900 tabular-nums">
              {orgStats.totalMembers} Personas
            </div>
          </div>
          <div>
            <div className="text-[11px] font-medium text-slate-500">Fichas Personales Completas</div>
            <div className="mt-0.5 font-mono text-lg font-bold text-emerald-700 tabular-nums">
              {orgStats.completedProfiles} / {orgStats.totalMembers}
            </div>
          </div>
        </div>

        {showOriginalImage && (
          <div className="mt-4 rounded-lg border border-slate-200 bg-slate-50 p-3">
            <div className="mb-2 flex items-center justify-between text-xs">
              <span className="font-bold text-slate-800">
                Documento Original de Referencia — {ORG_CHART_TITLE}
              </span>
              <button
                type="button"
                onClick={() => setShowOriginalImage(false)}
                className="font-semibold text-slate-600 hover:text-slate-900"
              >
                Cerrar vista
              </button>
            </div>
            <div className="overflow-hidden rounded border border-slate-300 bg-white">
              <img
                src={ORG_CHART_IMAGE_PATH}
                alt="Estructura Organizacional Mantenimiento Tanque - Documento Original"
                className="mx-auto max-h-[460px] w-auto object-contain"
              />
            </div>
          </div>
        )}
      </section>

      {/* Interactive Orthogonal Organizational Chart */}
      <section className="sgm-card overflow-hidden">
        <div className="sgm-section-header">
          <div className="flex items-center gap-2">
            <Network className="h-4 w-4 text-sky-700" />
            <div>
              <h4 className="text-sm font-bold text-slate-900">
                Diagrama Jerárquico Interactivo (Clic en cualquier cargo para editar datos personales)
              </h4>
              <p className="text-xs text-slate-600">
                Deslice horizontalmente en pantallas pequeñas para recorrer las 5 líneas de
                supervisión y sus equipos operativos.
              </p>
            </div>
          </div>
        </div>

        <div className="overflow-x-auto bg-slate-50/40 p-4 sm:p-6">
          <div className="mx-auto min-w-[960px] max-w-[1160px]">
            {/* Tier 1: ING. RESIDENTE */}
            <div className="flex justify-center">
              <div className="w-64">
                {renderOrgBox(ORG_CHART_NODE_BY_ID['ORG-ING-RESIDENTE'], 'root')}
              </div>
            </div>

            {/* Vertical spine down + Lateral Staff Branch (PLANIFICACIÓN Y GESTIÓN) */}
            <div className="grid grid-cols-[1fr_2px_1fr] items-stretch">
              <div />
              <div className="mx-auto w-px bg-slate-500" />
              <div className="flex items-center py-3">
                <div className="h-px w-10 shrink-0 bg-slate-500" />
                <div className="w-64 shrink-0">
                  {renderOrgBox(ORG_CHART_NODE_BY_ID['ORG-PLANIFICACION'], 'staff')}
                </div>
              </div>
            </div>

            {/* Spine segment dropping onto the 5-branch bus */}
            <div className="flex justify-center">
              <div className="h-5 w-px bg-slate-500" />
            </div>

            {/* Tier 2 & Tier 3: 5 Supervisory Branches */}
            <div className="grid grid-cols-5 gap-3">
              {/* Branch 1: SUPV. DE EJECUCIÓN DE MANTENIMIENTO + OBREROS / PERSONAL TÉCNICO */}
              <div className="flex flex-col">
                <div className="relative h-5">
                  <div className="absolute left-1/2 -right-1.5 top-0 h-px bg-slate-500" />
                  <div className="absolute bottom-0 left-1/2 top-0 w-px bg-slate-500" />
                </div>
                {renderOrgBox(ORG_CHART_NODE_BY_ID['ORG-SUPV-MANT'], 'branch')}
                <div className="mx-auto h-5 w-px bg-slate-500" />
                <div className="space-y-2 rounded-md border border-slate-500 bg-white p-2">
                  {renderOrgBox(ORG_CHART_NODE_BY_ID['ORG-OBREROS'], 'sub')}
                  {renderOrgBox(ORG_CHART_NODE_BY_ID['ORG-PERSONAL-TEC'], 'sub')}
                </div>
              </div>

              {/* Branch 2: ** COORD. GESTIÓN DE LA CALIDAD */}
              <div className="flex flex-col">
                <div className="relative h-5">
                  <div className="absolute -left-1.5 -right-1.5 top-0 h-px bg-slate-500" />
                  <div className="absolute bottom-0 left-1/2 top-0 w-px bg-slate-500" />
                </div>
                {renderOrgBox(ORG_CHART_NODE_BY_ID['ORG-COORD-CALIDAD'], 'branch')}
              </div>

              {/* Branch 3: SUPV. SEGURIDAD E HIGIENE OCUPACIONAL + CHOFER DE AMBULANCIA / TÉCNICO PARAMÉDICO */}
              <div className="flex flex-col">
                <div className="relative h-5">
                  <div className="absolute -left-1.5 -right-1.5 top-0 h-px bg-slate-500" />
                  <div className="absolute bottom-0 left-1/2 top-0 w-px bg-slate-500" />
                </div>
                {renderOrgBox(ORG_CHART_NODE_BY_ID['ORG-SUPV-SIAHO'], 'branch')}
                <div className="mx-auto h-5 w-px bg-slate-500" />
                <div className="space-y-2 rounded-md border border-slate-500 bg-white p-2">
                  {renderOrgBox(ORG_CHART_NODE_BY_ID['ORG-CHOFER-AMB'], 'sub')}
                  {renderOrgBox(ORG_CHART_NODE_BY_ID['ORG-PARAMEDICO'], 'sub')}
                </div>
              </div>

              {/* Branch 4: SUPV. GESTIÓN AMBIENTAL */}
              <div className="flex flex-col">
                <div className="relative h-5">
                  <div className="absolute -left-1.5 -right-1.5 top-0 h-px bg-slate-500" />
                  <div className="absolute bottom-0 left-1/2 top-0 w-px bg-slate-500" />
                </div>
                {renderOrgBox(ORG_CHART_NODE_BY_ID['ORG-SUPV-AMBIENTAL'], 'branch')}
              </div>

              {/* Branch 5: SUPV. LOGÍSTICA OPERACIONAL + PERSONAL DE APOYO LOGÍSTICO */}
              <div className="flex flex-col">
                <div className="relative h-5">
                  <div className="absolute -left-1.5 right-1/2 top-0 h-px bg-slate-500" />
                  <div className="absolute bottom-0 left-1/2 top-0 w-px bg-slate-500" />
                </div>
                {renderOrgBox(ORG_CHART_NODE_BY_ID['ORG-SUPV-LOGISTICA'], 'branch')}
                <div className="mx-auto h-5 w-px bg-slate-500" />
                <div className="space-y-2 rounded-md border border-slate-500 bg-white p-2">
                  {renderOrgBox(ORG_CHART_NODE_BY_ID['ORG-APOYO-LOGISTICO'], 'sub')}
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Dedicated Personal Data Section for Selected Org Chart Role/Member */}
      <section ref={editorSectionRef} id="org-personal-data-editor" className="sgm-card overflow-hidden">
        <div className="sgm-section-header">
          <div className="min-w-0 space-y-0.5">
            <div className="flex flex-wrap items-center gap-2">
              <IdCard className="h-4 w-4 text-sky-700" />
              <h4 className="text-sm font-bold text-slate-900">
                Datos Personales del Integrante — {selectedNode.title}
              </h4>
              <span className="font-mono text-xs font-bold text-sky-800">
                ({selectedNode.code})
              </span>
            </div>
            <p className="text-xs text-slate-600">{selectedNode.scope}</p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => handleSelectRole(selectedRoleId, { createNew: true })}
              className="sgm-btn-secondary border-sky-300 bg-sky-50 text-sky-900 hover:bg-sky-100"
            >
              <UserPlus className="h-3.5 w-3.5 text-sky-700" />
              Agregar Integrante a este Cargo
            </button>
          </div>
        </div>

        <div className="space-y-4 p-4 sm:p-5">
          {/* Quick Role Selector + Assigned Members Switcher */}
          <div className="grid grid-cols-1 gap-3 rounded-lg border border-slate-200 bg-slate-50 p-3 md:grid-cols-2">
            <label className="block text-xs">
              <span className="font-semibold text-slate-700">
                Cargo en el Organigrama (12 Posiciones)
              </span>
              <select
                value={selectedRoleId}
                onChange={(e) => handleSelectRole(e.target.value as OrgChartRoleId)}
                className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-900 focus:border-sky-600 focus:outline-none"
              >
                {ORG_CHART_NODES.map((n) => {
                  const count = membersByRole.get(n.id)?.length ?? 0;
                  return (
                    <option key={n.id} value={n.id}>
                      {n.code} · {n.title} ({count} asignado{count === 1 ? '' : 's'})
                    </option>
                  );
                })}
              </select>
            </label>

            <div className="text-xs">
              <div className="font-semibold text-slate-700">
                Integrantes en {selectedNode.shortTitle} ({roleMembers.length})
              </div>
              {roleMembers.length === 0 ? (
                <div className="mt-1.5 text-amber-800">
                  Ningún integrante registrado aún para este cargo. Complete el formulario abajo
                  para guardarlo.
                </div>
              ) : (
                <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                  {roleMembers.map((m) => {
                    const isCurrent = !isCreatingNewInRole && activeMember?.id === m.id;
                    return (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => handleSelectRole(selectedRoleId, { memberId: m.id })}
                        className={`inline-flex items-center gap-1.5 rounded border px-2.5 py-1 text-xs font-semibold transition-colors ${
                          isCurrent
                            ? 'border-sky-700 bg-sky-700 text-white'
                            : 'border-slate-300 bg-white text-slate-800 hover:border-sky-500'
                        }`}
                      >
                        <span>{m.fullName}</span>
                        {m.nationalId && m.nationalId !== 'Por Registrar' && (
                          <span
                            className={`font-mono text-[10px] ${
                              isCurrent ? 'text-sky-100' : 'text-slate-500'
                            }`}
                          >
                            {m.nationalId}
                          </span>
                        )}
                      </button>
                    );
                  })}
                  {isCreatingNewInRole && (
                    <span className="rounded border border-emerald-600 bg-emerald-50 px-2.5 py-1 text-xs font-bold text-emerald-900">
                      + Nuevo Registro
                    </span>
                  )}
                </div>
              )}
            </div>
          </div>

          {feedback && (
            <div
              role="status"
              className={`flex items-center justify-between gap-2 rounded-md border px-3 py-2 text-xs ${
                feedback.kind === 'success'
                  ? 'border-emerald-300 bg-emerald-50 text-emerald-950'
                  : 'border-rose-300 bg-rose-50 text-rose-950'
              }`}
            >
              <span className="flex items-center gap-1.5 font-semibold">
                <CheckCircle2 className="h-4 w-4 shrink-0" />
                {feedback.text}
              </span>
              <button
                type="button"
                onClick={() => setFeedback(null)}
                className="font-semibold hover:underline"
              >
                Cerrar
              </button>
            </div>
          )}

          {/* Full Personal Data Entry Form */}
          <form onSubmit={handleSavePersonalData} className="space-y-4 text-xs">
            <div>
              <h5 className="mb-2 text-[11px] font-bold uppercase tracking-wider text-sky-800">
                1. Identificación y Datos Personales
              </h5>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <label className="block sm:col-span-2">
                  <span className="font-semibold text-slate-700">Nombre y Apellido Completo *</span>
                  <input
                    type="text"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Ej: Carlos Eduardo Pérez Mendoza"
                    className="mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-1.5 text-slate-900 focus:border-sky-600 focus:outline-none"
                  />
                </label>

                <label className="block">
                  <span className="font-semibold text-slate-700">Cédula de Identidad / ID *</span>
                  <input
                    type="text"
                    value={nationalId}
                    onChange={(e) => setNationalId(e.target.value)}
                    placeholder="Ej: V-19.450.123"
                    className="mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-1.5 font-mono text-slate-900 focus:border-sky-600 focus:outline-none"
                  />
                </label>

                <label className="block">
                  <span className="font-semibold text-slate-700">Teléfono Móvil</span>
                  <input
                    type="text"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="Ej: +58 412-555-0190"
                    className="mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-1.5 font-mono text-slate-900 focus:border-sky-600 focus:outline-none"
                  />
                </label>

                <label className="block">
                  <span className="font-semibold text-slate-700">Correo Electrónico</span>
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="integrante@empresa.com"
                    className="mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-1.5 text-slate-900 focus:border-sky-600 focus:outline-none"
                  />
                </label>

                <label className="block">
                  <span className="font-semibold text-slate-700">Fecha de Nacimiento</span>
                  <input
                    type="date"
                    value={birthDate}
                    onChange={(e) => setBirthDate(e.target.value)}
                    className="mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-1.5 font-mono text-slate-900 focus:border-sky-600 focus:outline-none"
                  />
                </label>

                <label className="block">
                  <span className="font-semibold text-slate-700">Grupo Sanguíneo</span>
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
                </label>

                <label className="block">
                  <span className="font-semibold text-slate-700">Fecha de Ingreso</span>
                  <input
                    type="date"
                    value={hireDate}
                    onChange={(e) => setHireDate(e.target.value)}
                    className="mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-1.5 font-mono text-slate-900 focus:border-sky-600 focus:outline-none"
                  />
                </label>

                <label className="block sm:col-span-2 lg:col-span-4">
                  <span className="font-semibold text-slate-700">Dirección de Habitación</span>
                  <input
                    type="text"
                    value={address}
                    onChange={(e) => setAddress(e.target.value)}
                    placeholder="Sector, municipio, estado"
                    className="mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-1.5 text-slate-900 focus:border-sky-600 focus:outline-none"
                  />
                </label>
              </div>
            </div>

            <div className="border-t border-slate-200 pt-3">
              <h5 className="mb-2 text-[11px] font-bold uppercase tracking-wider text-sky-800">
                2. Contacto de Emergencia y Datos SIAHO / Operativos
              </h5>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <label className="block">
                  <span className="font-semibold text-slate-700">Contacto de Emergencia</span>
                  <input
                    type="text"
                    value={emergencyContactName}
                    onChange={(e) => setEmergencyContactName(e.target.value)}
                    placeholder="Nombre y parentesco"
                    className="mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-1.5 text-slate-900 focus:border-sky-600 focus:outline-none"
                  />
                </label>

                <label className="block">
                  <span className="font-semibold text-slate-700">Teléfono de Emergencia</span>
                  <input
                    type="text"
                    value={emergencyContactPhone}
                    onChange={(e) => setEmergencyContactPhone(e.target.value)}
                    placeholder="Ej: +58 414-555-0144"
                    className="mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-1.5 font-mono text-slate-900 focus:border-sky-600 focus:outline-none"
                  />
                </label>

                <label className="block">
                  <span className="font-semibold text-slate-700">Certificación / Licencia</span>
                  <input
                    type="text"
                    value={certificationCode}
                    onChange={(e) => setCertificationCode(e.target.value)}
                    placeholder="CIV, API 653, Licencia 5ta, MPPS, ASME..."
                    className="mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-1.5 font-mono text-slate-900 focus:border-sky-600 focus:outline-none"
                  />
                </label>

                <label className="block">
                  <span className="font-semibold text-slate-700">Aptitud Médica / SIAHO</span>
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
                </label>

                <label className="block">
                  <span className="font-semibold text-slate-700">Cargo Específico en Obra</span>
                  <input
                    type="text"
                    value={cargoEspecifico}
                    onChange={(e) => setCargoEspecifico(e.target.value)}
                    className="mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-1.5 text-slate-900 focus:border-sky-600 focus:outline-none"
                  />
                </label>

                <label className="block">
                  <span className="font-semibold text-slate-700">Especialidad EDT (HH)</span>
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
                </label>

                <label className="block">
                  <span className="font-semibold text-slate-700">Tanque / Frente Asignado</span>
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
                </label>

                <label className="block">
                  <span className="font-semibold text-slate-700">Turno / Nivel</span>
                  <div className="mt-1 grid grid-cols-2 gap-1.5">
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
                      aria-label="Turno"
                      className="w-full rounded-md border border-slate-300 bg-white px-2 py-1.5 text-[11px] text-slate-900"
                    >
                      <option value="Diurno (07:00-15:00)">Diurno</option>
                      <option value="Mixto / Rotativo">Mixto</option>
                      <option value="Permanencia Obra">Permanencia</option>
                    </select>
                    <select
                      value={level}
                      onChange={(e) => setLevel(e.target.value as PersonnelLevel)}
                      aria-label="Nivel jerárquico"
                      className="w-full rounded-md border border-slate-300 bg-white px-2 py-1.5 text-[11px] text-slate-900"
                    >
                      {PERSONNEL_LEVELS.map((lvl) => (
                        <option key={lvl} value={lvl}>
                          {lvl.split('·')[0].trim()}
                        </option>
                      ))}
                    </select>
                  </div>
                </label>

                <label className="block sm:col-span-2 lg:col-span-4">
                  <span className="font-semibold text-slate-700">
                    Observaciones / Tallas EPP / Cursos Adicionales
                  </span>
                  <input
                    type="text"
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="Ej: Braga talla L, bota 42, curso de espacios confinados y rescate vigente"
                    className="mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-1.5 text-slate-900 focus:border-sky-600 focus:outline-none"
                  />
                </label>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 pt-3">
              <div className="flex flex-wrap items-center gap-2">
                {activeMember && (
                  <button
                    type="button"
                    onClick={() => setQrMember(activeMember)}
                    className="sgm-btn-secondary border-sky-300 bg-sky-50 text-sky-900 hover:bg-sky-100"
                  >
                    <QrCode className="h-3.5 w-3.5 text-sky-700" />
                    Ver Carnet QR
                  </button>
                )}

                {activeMember &&
                  activeMember.id !== 'PER-001' &&
                  activeMember.id !== 'PER-002' && (
                    <button
                      type="button"
                      onClick={() => {
                        onDeleteMember(activeMember.id);
                        setSelectedMemberId(null);
                        setFeedback({
                          kind: 'success',
                          text: `Integrante "${activeMember.fullName}" removido de ${selectedNode.title}.`,
                        });
                      }}
                      className="inline-flex items-center gap-1 rounded-md border border-rose-200 bg-white px-3 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-50"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      Eliminar Registro
                    </button>
                  )}
              </div>

              <button type="submit" className="sgm-btn-primary">
                <UserPlus className="h-3.5 w-3.5" />
                {activeMember
                  ? 'Guardar Cambios Personales'
                  : `Registrar en ${selectedNode.shortTitle}`}
              </button>
            </div>
          </form>
        </div>
      </section>

      {/* Complete Matrix of All 12 Org Chart Positions & Personal Data Status */}
      <section className="sgm-card overflow-hidden">
        <div className="sgm-section-header">
          <div className="flex items-center gap-2">
            <Users className="h-4 w-4 text-sky-700" />
            <h4 className="text-sm font-bold text-slate-900">
              Resumen Completo por Cargo del Organigrama ({ORG_CHART_NODES.length} Cargos)
            </h4>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[820px] border-collapse text-left text-xs">
            <thead>
              <tr className="sgm-table-head">
                <th className="px-3 py-2.5">Cód.</th>
                <th className="px-3 py-2.5">Cargo Oficial</th>
                <th className="px-3 py-2.5">Integrante(s) Registrado(s)</th>
                <th className="px-3 py-2.5">Cédula / Teléfono</th>
                <th className="px-3 py-2.5 text-center">Sangre / SIAHO</th>
                <th className="px-4 py-2.5 text-right">Ficha Personal</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {ORG_CHART_NODES.map((node) => {
                const list = membersByRole.get(node.id) ?? [];
                return (
                  <tr
                    key={node.id}
                    className={
                      selectedRoleId === node.id ? 'bg-sky-50/70' : 'hover:bg-slate-50'
                    }
                  >
                    <td className="whitespace-nowrap px-3 py-2.5 font-mono font-bold text-sky-800">
                      {node.code}
                    </td>
                    <td className="px-3 py-2.5">
                      <div className="font-bold text-slate-900">{node.title}</div>
                      {node.reportsTo && (
                        <div className="text-[10.5px] text-slate-500">
                          Reporta a: {ORG_CHART_NODE_BY_ID[node.reportsTo].shortTitle}
                        </div>
                      )}
                    </td>
                    <td className="px-3 py-2.5">
                      {list.length === 0 ? (
                        <span className="font-medium text-amber-800">
                          Sin integrante asignado
                        </span>
                      ) : (
                        <div className="space-y-0.5">
                          {list.map((m) => (
                            <div key={m.id} className="font-semibold text-slate-900">
                              {m.fullName}
                            </div>
                          ))}
                        </div>
                      )}
                    </td>
                    <td className="px-3 py-2.5 font-mono text-[11px] text-slate-700">
                      {list.length === 0 ? (
                        '—'
                      ) : (
                        <div className="space-y-0.5">
                          {list.map((m) => (
                            <div key={m.id} className="flex items-center gap-2">
                              <span>{m.nationalId || 'Por registrar'}</span>
                              <span className="text-slate-300">·</span>
                              <span className="inline-flex items-center gap-0.5">
                                <Phone className="h-2.5 w-2.5 text-slate-400" />
                                {m.phone || 'Por registrar'}
                              </span>
                            </div>
                          ))}
                        </div>
                      )}
                    </td>
                    <td className="px-3 py-2.5 text-center">
                      {list.length === 0 ? (
                        <span className="text-[11px] text-slate-400">—</span>
                      ) : (
                        <div className="space-y-0.5">
                          {list.map((m) => (
                            <div
                              key={m.id}
                              className="inline-flex items-center gap-1.5 text-[11px]"
                            >
                              <HeartPulse className="h-3 w-3 text-rose-600" />
                              <span className="font-mono font-bold text-slate-800">
                                {m.bloodType}
                              </span>
                              <ShieldCheck className="h-3 w-3 text-emerald-700" />
                              <span className="text-slate-700">{m.aptitude}</span>
                            </div>
                          ))}
                        </div>
                      )}
                    </td>
                    <td className="whitespace-nowrap px-4 py-2.5 text-right">
                      <button
                        type="button"
                        onClick={() => handleSelectRole(node.id, { scrollToEditor: true })}
                        className="rounded border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-800 hover:border-sky-600 hover:text-sky-700"
                      >
                        {list.length === 0 ? 'Ingresar Datos' : 'Editar Datos'}
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {qrMember && <MemberQrBadgeModal member={qrMember} onClose={() => setQrMember(null)} />}
    </div>
  );
}
