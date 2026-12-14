import { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Copy,
  Loader2,
  Trash2,
  UserCheck,
  UserX,
  Users,
  X,
} from 'lucide-react';
import {
  BOOTSTRAP_ADMIN_EMAIL,
  ProcuraInviteRecord,
  ProcuraMemberRecord,
  ProcuraMemberRole,
  removeProcuraInvite,
  subscribeProcuraAdminDirectory,
  updateProcuraMemberAccess,
} from '../../utils/firebaseProcuraSync';

export interface ProcuraAuthorizedUsersModalProps {
  open: boolean;
  onClose: () => void;
  currentUserUid: string;
  onNotify?: (tone: 'ok' | 'err', message: string) => void;
}

export function ProcuraAuthorizedUsersModal({
  open,
  onClose,
  onNotify,
}: ProcuraAuthorizedUsersModalProps) {
  const [members, setMembers] = useState<ProcuraMemberRecord[]>([]);
  const [invites, setInvites] = useState<ProcuraInviteRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [copiedUrl, setCopiedUrl] = useState(false);

  useEffect(() => {
    if (!open) return;
    setLoading(true);
    const unsubscribe = subscribeProcuraAdminDirectory({
      onMembers: (nextMembers) => {
        setMembers(nextMembers);
        setLoading(false);
      },
      onInvites: (nextInvites) => {
        setInvites(nextInvites);
        setLoading(false);
      },
      onError: () => {
        setLoading(false);
      },
    });
    return unsubscribe;
  }, [open]);

  if (!open) return null;

  const handleToggleMember = async (member: ProcuraMemberRecord) => {
    if (member.emailLower === BOOTSTRAP_ADMIN_EMAIL) {
      onNotify?.('err', 'El administrador principal no puede desactivarse.');
      return;
    }
    try {
      await updateProcuraMemberAccess({
        member,
        active: !member.active,
        role: member.role,
      });
      onNotify?.(
        'ok',
        `${member.fullName} ${!member.active ? 'habilitado' : 'suspendido'} en línea.`
      );
    } catch (err) {
      onNotify?.(
        'err',
        err instanceof Error ? err.message : 'Error al actualizar permisos.'
      );
    }
  };

  const handleChangeMemberRole = async (
    member: ProcuraMemberRecord,
    nextRole: ProcuraMemberRole
  ) => {
    if (member.emailLower === BOOTSTRAP_ADMIN_EMAIL && nextRole !== 'admin') {
      onNotify?.('err', 'El administrador principal conserva rol Administrador.');
      return;
    }
    try {
      await updateProcuraMemberAccess({
        member,
        active: member.active,
        role: nextRole,
      });
      onNotify?.('ok', `Rol actualizado para ${member.fullName}.`);
    } catch (err) {
      onNotify?.('err', err instanceof Error ? err.message : 'Error al actualizar rol.');
    }
  };

  const handleDeleteInvite = async (inv: ProcuraInviteRecord) => {
    try {
      await removeProcuraInvite(inv.inviteId);
      onNotify?.('ok', `Invitación eliminada para ${inv.emailLower}.`);
    } catch (err) {
      onNotify?.('err', err instanceof Error ? err.message : 'Error al eliminar invitación.');
    }
  };

  const shareUrl = typeof window !== 'undefined' ? window.location.origin : '';

  const handleCopyUrl = () => {
    if (!shareUrl || !navigator.clipboard) return;
    void navigator.clipboard.writeText(shareUrl).then(() => {
      setCopiedUrl(true);
      window.setTimeout(() => setCopiedUrl(false), 2500);
    });
  };

  const memberEmails = new Set(members.map((m) => m.emailLower));
  const pendingInvites = invites.filter((inv) => !memberEmails.has(inv.emailLower));

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-xs">
      <div className="flex max-h-[90vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-200 bg-slate-900 px-5 py-4 text-white">
          <div className="flex items-center gap-2.5">
            <Users className="h-5 w-5 text-sky-400" />
            <div>
              <h3 className="text-sm font-extrabold">
                Gestión de Usuarios Autorizados — SGM API 653 y Procura
              </h3>
              <p className="text-[11px] text-slate-300">
                Autoriza correos Google para registrar datos, evidencias, OT y procura y ver los cambios en tiempo real desde cualquier dispositivo del mundo.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-md p-1 text-slate-300 hover:bg-slate-800 hover:text-white"
            aria-label="Cerrar"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 space-y-5 overflow-y-auto p-5">
          {/* Global Access Link */}
          {shareUrl && (
            <div className="flex flex-col justify-between gap-2 rounded-xl border border-sky-200 bg-sky-50 px-4 py-3 sm:flex-row sm:items-center">
              <div className="min-w-0">
                <div className="text-[11px] font-bold uppercase tracking-wider text-sky-900">
                  Enlace Mundial del Sistema
                </div>
                <div className="truncate font-mono text-xs text-sky-800">{shareUrl}</div>
              </div>
              <button
                type="button"
                onClick={handleCopyUrl}
                className="inline-flex shrink-0 items-center gap-1.5 rounded-md border border-sky-300 bg-white px-3 py-1.5 text-xs font-bold text-sky-900 hover:bg-sky-100"
              >
                {copiedUrl ? (
                  <>
                    <CheckCircle2 className="h-3.5 w-3.5 text-emerald-700" />
                    <span>Enlace copiado</span>
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5" />
                    <span>Copiar enlace</span>
                  </>
                )}
              </button>
            </div>
          )}

          {/* Active Members Table */}
          <div>
            <h4 className="mb-2 text-xs font-extrabold uppercase tracking-wider text-slate-700">
              Usuarios Activos Conectados ({members.length})
            </h4>

            {loading ? (
              <div className="flex items-center gap-2 py-4 text-xs text-slate-500">
                <Loader2 className="h-4 w-4 animate-spin" />
                <span>Cargando directorio de usuarios...</span>
              </div>
            ) : members.length === 0 ? (
              <p className="rounded-lg border border-dashed border-slate-300 p-4 text-center text-xs text-slate-500">
                Aún no hay usuarios activos registrados.
              </p>
            ) : (
              <div className="divide-y divide-slate-200 rounded-xl border border-slate-200">
                {members.map((m) => {
                  const isMainAdmin = m.emailLower === BOOTSTRAP_ADMIN_EMAIL;
                  return (
                    <div
                      key={m.uid}
                      className="flex flex-col justify-between gap-2 p-3 sm:flex-row sm:items-center"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="truncate text-xs font-bold text-slate-900">
                            {m.fullName}
                          </span>
                          <span
                            className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${
                              m.active
                                ? 'bg-emerald-100 text-emerald-800'
                                : 'bg-rose-100 text-rose-800'
                            }`}
                          >
                            {m.active ? 'Activo' : 'Suspendido'}
                          </span>
                        </div>
                        <div className="text-[11px] text-slate-600">
                          {m.emailLower} · {m.roleTitle}
                        </div>
                      </div>

                      <div className="flex items-center gap-2">
                        <select
                          aria-label={`Rol de ${m.fullName}`}
                          value={m.role}
                          disabled={isMainAdmin}
                          onChange={(e) =>
                            void handleChangeMemberRole(m, e.target.value as ProcuraMemberRole)
                          }
                          className="rounded border border-slate-300 bg-white px-2 py-1 text-[11px] font-semibold text-slate-800 disabled:bg-slate-100"
                        >
                          <option value="editor">Editor Procura</option>
                          <option value="admin">Administrador</option>
                          <option value="viewer">Solo Lectura</option>
                        </select>

                        {!isMainAdmin && (
                          <button
                            type="button"
                            onClick={() => void handleToggleMember(m)}
                            className={`inline-flex items-center gap-1 rounded border px-2.5 py-1 text-[11px] font-bold ${
                              m.active
                                ? 'border-rose-300 bg-rose-50 text-rose-800 hover:bg-rose-100'
                                : 'border-emerald-300 bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
                            }`}
                          >
                            {m.active ? (
                              <>
                                <UserX className="h-3.5 w-3.5" />
                                <span>Revocar</span>
                              </>
                            ) : (
                              <>
                                <UserCheck className="h-3.5 w-3.5" />
                                <span>Reactivar</span>
                              </>
                            )}
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Pending Invitations */}
          {pendingInvites.length > 0 && (
            <div>
              <h4 className="mb-2 text-xs font-extrabold uppercase tracking-wider text-slate-700">
                Autorizaciones Pendientes de Primer Ingreso ({pendingInvites.length})
              </h4>
              <div className="divide-y divide-slate-200 rounded-xl border border-slate-200 bg-slate-50/70">
                {pendingInvites.map((inv) => (
                  <div
                    key={inv.inviteId}
                    className="flex items-center justify-between gap-2 p-3"
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-slate-900">
                        {inv.fullName}{' '}
                        <span className="ml-1 rounded bg-sky-100 px-1.5 py-0.5 text-[10px] font-bold text-sky-900">
                          {inv.role}
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-600">
                        {inv.emailLower} · {inv.roleTitle}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => void handleDeleteInvite(inv)}
                      className="inline-flex items-center gap-1 rounded border border-rose-300 bg-white px-2.5 py-1 text-[11px] font-bold text-rose-700 hover:bg-rose-50"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      <span>Eliminar</span>
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
