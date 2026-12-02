import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { INSTITUTIONAL_META } from '../data/activitiesData';
import { drawOfficialLogoInPdf } from './officialLogoAsset';
import {
  AREA_BY_ID,
  AreaActivityReportRecord,
  AreaId,
  AreaRecordStatus,
  PublicAreaUser,
} from './areaWorkspaceTypes';

export interface AreaAuthSession {
  token: string;
  user: PublicAreaUser;
}

export interface OnlineAreaPresence {
  clientId: string;
  userId?: string;
  userName: string;
  areaLabel: string;
  deviceType: 'Móvil' | 'Escritorio';
  connectedAtIso: string;
}

export type AreaSyncConnectionStatus = 'connecting' | 'connected' | 'http_fallback';

export interface AreaRecordCreatePayload {
  clientMutationId?: string;
  areaId: AreaId;
  title: string;
  activityType: string;
  tankRef: string;
  otRef: string;
  dateYmd: string;
  status: AreaRecordStatus;
  progressPct: number;
  hoursSpent: number;
  summary: string;
  findingsOrNotes: string;
  correctiveActions: string;
}

export interface AreaRecordUpdatePayload {
  title?: string;
  activityType?: string;
  tankRef?: string;
  otRef?: string;
  dateYmd?: string;
  status?: AreaRecordStatus;
  progressPct?: number;
  hoursSpent?: number;
  summary?: string;
  findingsOrNotes?: string;
  correctiveActions?: string;
  editSummary?: string;
}

export interface AdminCreateAreaUserPayload {
  fullName: string;
  username: string;
  roleTitle: string;
  primaryArea: AreaId;
  allowedAreas: AreaId[];
  isAdmin: boolean;
  initialPassword?: string;
}

export interface AdminUpdateAreaUserPayload {
  fullName?: string;
  roleTitle?: string;
  primaryArea?: AreaId;
  allowedAreas?: AreaId[];
  isAdmin?: boolean;
  active?: boolean;
  resetPassword?: boolean;
}

async function parseApiJson<T>(res: Response): Promise<T & { ok?: boolean; error?: string; needsClaim?: boolean }> {
  try {
    return (await res.json()) as T & { ok?: boolean; error?: string; needsClaim?: boolean };
  } catch {
    return {
      ok: false,
      error: `Respuesta inválida del servidor (${res.status})`,
    } as T & { ok?: boolean; error?: string; needsClaim?: boolean };
  }
}

export async function fetchAreaUsers(): Promise<
  { ok: true; users: PublicAreaUser[] } | { ok: false; error: string }
> {
  try {
    const res = await fetch('/api/area-auth/users', { cache: 'no-store' });
    const data = await parseApiJson<{ users?: PublicAreaUser[] }>(res);
    if (!res.ok || !data.ok || !Array.isArray(data.users)) {
      return { ok: false, error: data.error || 'No se pudieron cargar los usuarios de área.' };
    }
    return { ok: true, users: data.users };
  } catch {
    return { ok: false, error: 'Sin conexión con el servidor SGM.' };
  }
}

export async function fetchAreaSessionMe(
  token: string
): Promise<{ ok: true; user: PublicAreaUser } | { ok: false; error: string }> {
  try {
    const res = await fetch('/api/area-auth/me', {
      cache: 'no-store',
      headers: {
        Authorization: `Bearer ${token}`,
      },
    });
    const data = await parseApiJson<{ user?: PublicAreaUser }>(res);
    if (!res.ok || !data.ok || !data.user) {
      return { ok: false, error: data.error || 'Sesión expirada.' };
    }
    return { ok: true, user: data.user };
  } catch {
    return { ok: false, error: 'Error de red al validar la sesión.' };
  }
}

export async function claimAreaUser(payload: {
  userId: string;
  password: string;
  fullName?: string;
}): Promise<{ ok: true; session: AreaAuthSession } | { ok: false; error: string }> {
  try {
    const res = await fetch('/api/area-auth/claim', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = await parseApiJson<{ user?: PublicAreaUser; token?: string }>(res);
    if (!res.ok || !data.ok || !data.user || !data.token) {
      return { ok: false, error: data.error || 'No se pudo activar el usuario.' };
    }
    return {
      ok: true,
      session: { token: data.token, user: data.user },
    };
  } catch {
    return { ok: false, error: 'Error de conexión al activar usuario.' };
  }
}

export async function loginAreaUser(payload: {
  userId?: string;
  username?: string;
  password: string;
}): Promise<
  | { ok: true; session: AreaAuthSession }
  | { ok: false; error: string; needsClaim?: boolean }
> {
  try {
    const res = await fetch('/api/area-auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = await parseApiJson<{ user?: PublicAreaUser; token?: string }>(res);
    if (!res.ok || !data.ok || !data.user || !data.token) {
      return {
        ok: false,
        error: data.error || 'Credenciales inválidas.',
        needsClaim: Boolean(data.needsClaim),
      };
    }
    return {
      ok: true,
      session: { token: data.token, user: data.user },
    };
  } catch {
    return { ok: false, error: 'Sin conexión con el servidor para iniciar sesión.' };
  }
}

export async function adminCreateAreaUser(
  token: string,
  payload: AdminCreateAreaUserPayload
): Promise<{ ok: true; user: PublicAreaUser } | { ok: false; error: string }> {
  try {
    const res = await fetch('/api/area-auth/users', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(payload),
    });
    const data = await parseApiJson<{ user?: PublicAreaUser }>(res);
    if (!res.ok || !data.ok || !data.user) {
      return { ok: false, error: data.error || 'No se pudo crear la cuenta de área.' };
    }
    return { ok: true, user: data.user };
  } catch {
    return { ok: false, error: 'Error de conexión al crear usuario.' };
  }
}

export async function adminUpdateAreaUser(
  token: string,
  userId: string,
  payload: AdminUpdateAreaUserPayload
): Promise<{ ok: true; user: PublicAreaUser } | { ok: false; error: string }> {
  try {
    const res = await fetch(`/api/area-auth/users/${encodeURIComponent(userId)}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(payload),
    });
    const data = await parseApiJson<{ user?: PublicAreaUser }>(res);
    if (!res.ok || !data.ok || !data.user) {
      return { ok: false, error: data.error || 'No se pudo actualizar el usuario.' };
    }
    return { ok: true, user: data.user };
  } catch {
    return { ok: false, error: 'Error de conexión al actualizar usuario.' };
  }
}

export async function fetchAreaWorkspaceRecords(): Promise<
  | { ok: true; records: AreaActivityReportRecord[]; presence: OnlineAreaPresence[] }
  | { ok: false; error: string }
> {
  try {
    const res = await fetch('/api/area-workspace/records', { cache: 'no-store' });
    const data = await parseApiJson<{
      records?: AreaActivityReportRecord[];
      presence?: OnlineAreaPresence[];
    }>(res);
    if (!res.ok || !data.ok || !Array.isArray(data.records)) {
      return { ok: false, error: data.error || 'No se pudieron obtener los registros en línea.' };
    }
    return {
      ok: true,
      records: data.records,
      presence: Array.isArray(data.presence) ? data.presence : [],
    };
  } catch {
    return { ok: false, error: 'Error de conexión al consultar registros en línea.' };
  }
}

export async function createAreaRecord(
  token: string,
  payload: AreaRecordCreatePayload
): Promise<{ ok: true; record: AreaActivityReportRecord } | { ok: false; error: string }> {
  try {
    const res = await fetch('/api/area-workspace/records', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(payload),
    });
    const data = await parseApiJson<{ record?: AreaActivityReportRecord }>(res);
    if (!res.ok || !data.ok || !data.record) {
      return { ok: false, error: data.error || 'No se pudo guardar el registro.' };
    }
    return { ok: true, record: data.record };
  } catch {
    return { ok: false, error: 'Error de conexión al guardar registro.' };
  }
}

export async function updateAreaRecord(
  token: string,
  recordId: string,
  payload: AreaRecordUpdatePayload
): Promise<{ ok: true; record: AreaActivityReportRecord } | { ok: false; error: string }> {
  try {
    const res = await fetch(`/api/area-workspace/records/${encodeURIComponent(recordId)}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(payload),
    });
    const data = await parseApiJson<{ record?: AreaActivityReportRecord }>(res);
    if (!res.ok || !data.ok || !data.record) {
      return { ok: false, error: data.error || 'No se pudo actualizar el registro.' };
    }
    return { ok: true, record: data.record };
  } catch {
    return { ok: false, error: 'Error de conexión al actualizar registro.' };
  }
}

export async function deleteAreaRecord(
  token: string,
  recordId: string
): Promise<{ ok: true; deletedId: string } | { ok: false; error: string }> {
  try {
    const res = await fetch(`/api/area-workspace/records/${encodeURIComponent(recordId)}`, {
      method: 'DELETE',
      headers: {
        Authorization: `Bearer ${token}`,
      },
    });
    const data = await parseApiJson<{ deletedId?: string }>(res);
    if (!res.ok || !data.ok) {
      return { ok: false, error: data.error || 'No se pudo eliminar el registro.' };
    }
    return { ok: true, deletedId: data.deletedId || recordId };
  } catch {
    return { ok: false, error: 'Error de conexión al eliminar registro.' };
  }
}

export interface AreaSyncCallbacks {
  onStatusChange: (status: AreaSyncConnectionStatus) => void;
  onInit: (payload: {
    users: PublicAreaUser[];
    records: AreaActivityReportRecord[];
    presence: OnlineAreaPresence[];
  }) => void;
  onUsersUpdated: (users: PublicAreaUser[]) => void;
  onPresenceUpdate: (presence: OnlineAreaPresence[]) => void;
  onRecordCreated: (record: AreaActivityReportRecord) => void;
  onRecordUpdated: (record: AreaActivityReportRecord) => void;
  onRecordDeleted: (recordId: string) => void;
}

function getOrCreateClientInstanceId(): string {
  if (typeof window === 'undefined') return 'acli-ssr';
  try {
    const key = 'sgm_area_sync_client_id_v1';
    const existing = window.sessionStorage.getItem(key);
    if (existing) return existing;
    const generated = `acli-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
    window.sessionStorage.setItem(key, generated);
    return generated;
  } catch {
    return `acli-${Date.now().toString(36)}`;
  }
}

function detectDeviceLabel(): 'Móvil' | 'Escritorio' {
  if (typeof navigator === 'undefined') return 'Escritorio';
  return /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent) ? 'Móvil' : 'Escritorio';
}

export class AreaWorkspaceSocketClient {
  private ws: WebSocket | null = null;
  private reconnectTimer: number | null = null;
  private pollTimer: number | null = null;
  private disposed = false;
  private clientId = getOrCreateClientInstanceId();
  private helloState: { token?: string; userName: string; areaLabel: string } = {
    userName: 'Visitante en Línea',
    areaLabel: 'consulta',
  };
  private callbacks: AreaSyncCallbacks;

  constructor(callbacks: AreaSyncCallbacks) {
    this.callbacks = callbacks;
  }

  public start(hello: { token?: string; userName: string; areaLabel: string }): void {
    this.helloState = hello;
    this.disposed = false;
    this.connect();
  }

  public updateIdentity(hello: { token?: string; userName: string; areaLabel: string }): void {
    this.helloState = hello;
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.sendHello();
    }
  }

  public dispose(): void {
    this.disposed = true;
    if (this.reconnectTimer !== null) {
      window.clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    this.stopPolling();
    if (this.ws) {
      try {
        this.ws.close();
      } catch {
        // Ignore socket close failures
      }
      this.ws = null;
    }
  }

  private sendHello(): void {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return;
    this.ws.send(
      JSON.stringify({
        type: 'area:hello',
        clientId: this.clientId,
        token: this.helloState.token,
        userName: this.helloState.userName,
        areaLabel: this.helloState.areaLabel,
        deviceType: detectDeviceLabel(),
      })
    );
  }

  private connect(): void {
    if (this.disposed || typeof window === 'undefined') return;
    this.callbacks.onStatusChange('connecting');

    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const url = `${protocol}//${window.location.host}/ws/area-sync`;

    try {
      const socket = new WebSocket(url);
      this.ws = socket;

      socket.onopen = () => {
        if (this.disposed) {
          socket.close();
          return;
        }
        this.stopPolling();
        this.callbacks.onStatusChange('connected');
        this.sendHello();
      };

      socket.onmessage = (event) => {
        try {
          const msg = JSON.parse(String(event.data)) as Record<string, unknown>;
          const type = typeof msg.type === 'string' ? msg.type : '';
          if (type === 'area:init') {
            this.callbacks.onInit({
              users: Array.isArray(msg.users) ? (msg.users as PublicAreaUser[]) : [],
              records: Array.isArray(msg.records) ? (msg.records as AreaActivityReportRecord[]) : [],
              presence: Array.isArray(msg.presence) ? (msg.presence as OnlineAreaPresence[]) : [],
            });
          } else if (type === 'users:updated' && Array.isArray(msg.users)) {
            this.callbacks.onUsersUpdated(msg.users as PublicAreaUser[]);
          } else if (type === 'presence:update' && Array.isArray(msg.presence)) {
            this.callbacks.onPresenceUpdate(msg.presence as OnlineAreaPresence[]);
          } else if (type === 'record:created' && msg.record) {
            this.callbacks.onRecordCreated(msg.record as AreaActivityReportRecord);
          } else if (type === 'record:updated' && msg.record) {
            this.callbacks.onRecordUpdated(msg.record as AreaActivityReportRecord);
          } else if (type === 'record:deleted' && typeof msg.recordId === 'string') {
            this.callbacks.onRecordDeleted(msg.recordId);
          }
        } catch {
          // Ignore malformed server events
        }
      };

      socket.onerror = () => {
        this.activateHttpFallback();
      };

      socket.onclose = () => {
        if (this.disposed) return;
        this.activateHttpFallback();
        if (this.reconnectTimer !== null) window.clearTimeout(this.reconnectTimer);
        this.reconnectTimer = window.setTimeout(() => {
          this.connect();
        }, 6000);
      };
    } catch {
      this.activateHttpFallback();
    }
  }

  private activateHttpFallback(): void {
    this.callbacks.onStatusChange('http_fallback');
    if (this.pollTimer === null && !this.disposed) {
      void this.runHttpSyncOnce();
      this.pollTimer = window.setInterval(() => {
        void this.runHttpSyncOnce();
      }, 10000);
    }
  }

  private stopPolling(): void {
    if (this.pollTimer !== null) {
      window.clearInterval(this.pollTimer);
      this.pollTimer = null;
    }
  }

  private async runHttpSyncOnce(): Promise<void> {
    const [usersRes, recRes] = await Promise.all([
      fetchAreaUsers(),
      fetchAreaWorkspaceRecords(),
    ]);
    if (this.disposed) return;
    if (usersRes.ok && recRes.ok) {
      this.callbacks.onInit({
        users: usersRes.users,
        records: recRes.records,
        presence: recRes.presence,
      });
    }
  }
}

export function generateAreaUserReportPdfBlob(params: {
  records: AreaActivityReportRecord[];
  areaTitle: string;
  generatedByName: string;
  generatedByRole: string;
  filterSummary: string;
}): Blob {
  const { records, areaTitle, generatedByName, generatedByRole, filterSummary } = params;
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'letter' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const marginX = 14;
  const nowStr = new Date().toLocaleString('es-VE');
  const logoW = drawOfficialLogoInPdf(doc, pageWidth - marginX - 24, 10, 24, 16);
  const headerMaxW = pageWidth - marginX * 2 - (logoW > 0 ? logoW + 5 : 0);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.setTextColor(30, 41, 59);
  doc.text(INSTITUTIONAL_META.empresa.toUpperCase(), marginX, 15);

  doc.setFontSize(14);
  doc.setTextColor(15, 23, 42);
  doc.text(
    doc.splitTextToSize(`Reporte Operativo en Línea — ${areaTitle}`, headerMaxW) as string[],
    marginX,
    22
  );

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(51, 65, 85);
  doc.text(
    doc.splitTextToSize(
      `Emitido por: ${generatedByName} (${generatedByRole})   ·   Fecha de emisión: ${nowStr}`,
      headerMaxW
    ) as string[],
    marginX,
    28.5
  );
  doc.text(`Filtro aplicado: ${filterSummary}   ·   Total registros: ${records.length}`, marginX, 34);

  doc.setDrawColor(15, 23, 42);
  doc.setLineWidth(0.4);
  doc.line(marginX, 37.5, pageWidth - marginX, 37.5);

  const totalHours = records.reduce((sum, r) => sum + (Number.isFinite(r.hoursSpent) ? r.hoursSpent : 0), 0);
  const completedCount = records.filter((r) => r.status === 'Completado').length;
  const reviewCount = records.filter((r) => r.status === 'Requiere Revisión').length;
  const avgProgress =
    records.length > 0
      ? Math.round(records.reduce((sum, r) => sum + r.progressPct, 0) / records.length)
      : 0;

  autoTable(doc, {
    startY: 41,
    margin: { left: marginX, right: marginX },
    head: [['Registros Incluidos', 'Completados', 'Requieren Revisión', 'Avance Promedio', 'Horas Reportadas']],
    body: [[
      String(records.length),
      String(completedCount),
      String(reviewCount),
      `${avgProgress}%`,
      `${totalHours.toFixed(1)} HH`,
    ]],
    theme: 'grid',
    headStyles: { fillColor: [30, 41, 59], textColor: 255, fontSize: 8, fontStyle: 'bold' },
    styles: { fontSize: 8.5, halign: 'center', cellPadding: 2.2 },
  });

  const startTableY =
    (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 6;

  autoTable(doc, {
    startY: startTableY,
    margin: { left: marginX, right: marginX },
    head: [['Fecha', 'Área', 'Responsable / Autor', 'Activo / OT', 'Título y Resumen Técnico', 'Estatus']],
    body: records.map((r) => {
      const areaLabel = AREA_BY_ID[r.areaId]?.shortLabel ?? r.areaId;
      const assetLine = r.otRef ? `${r.tankRef} · ${r.otRef}` : r.tankRef;
      const bodyParts = [
        `${r.title} [${r.activityType}]`,
        r.summary ? `Detalle: ${r.summary}` : '',
        r.findingsOrNotes ? `Hallazgos: ${r.findingsOrNotes}` : '',
        r.correctiveActions ? `Acción: ${r.correctiveActions}` : '',
      ]
        .filter(Boolean)
        .join('\n');
      return [
        r.dateYmd,
        areaLabel,
        `${r.authorName}\n(Rev. ${r.revision})`,
        assetLine,
        bodyParts,
        `${r.status}\n${r.progressPct}% · ${r.hoursSpent.toFixed(1)}h`,
      ];
    }),
    theme: 'grid',
    headStyles: { fillColor: [15, 23, 42], textColor: 255, fontSize: 7.8, fontStyle: 'bold' },
    styles: { fontSize: 7.5, cellPadding: 2, textColor: [30, 41, 59], valign: 'top' },
    columnStyles: {
      0: { cellWidth: 20 },
      1: { cellWidth: 22, fontStyle: 'bold' },
      2: { cellWidth: 32 },
      3: { cellWidth: 24 },
      4: { cellWidth: 'auto' },
      5: { cellWidth: 24, halign: 'center' },
    },
  });

  const pageCount = doc.getNumberOfPages();
  for (let p = 1; p <= pageCount; p += 1) {
    doc.setPage(p);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(100, 116, 139);
    doc.text(
      `${INSTITUTIONAL_META.sistema} — ${INSTITUTIONAL_META.empresa}`,
      marginX,
      269
    );
    doc.text(`Página ${p} de ${pageCount}`, pageWidth - marginX, 269, { align: 'right' });
  }

  return doc.output('blob');
}

function escapeCsvCell(value: string | number): string {
  const str = String(value ?? '');
  if (/[",\n\r;]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function exportAreaRecordsCsv(
  records: AreaActivityReportRecord[],
  filenamePrefix: string
): void {
  const headers = [
    'ID',
    'Fecha',
    'Area',
    'Tipo Actividad',
    'Titulo',
    'Tanque / Activo',
    'OT / Referencia',
    'Estatus',
    'Avance (%)',
    'Horas (HH)',
    'Autor',
    'Cargo',
    'Revision',
    'Resumen Tecnico',
    'Hallazgos / Notas',
    'Acciones / Seguimiento',
    'Ultima Edicion',
    'Editado Por',
  ];

  const rows = records.map((r) => [
    r.id,
    r.dateYmd,
    AREA_BY_ID[r.areaId]?.label ?? r.areaId,
    r.activityType,
    r.title,
    r.tankRef,
    r.otRef,
    r.status,
    r.progressPct,
    r.hoursSpent,
    r.authorName,
    r.authorRole,
    r.revision,
    r.summary,
    r.findingsOrNotes,
    r.correctiveActions,
    r.updatedAtIso,
    r.updatedByName,
  ]);

  const csvContent =
    '\uFEFF' +
    [headers, ...rows]
      .map((line) => line.map(escapeCsvCell).join(','))
      .join('\r\n');

  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = `${filenamePrefix}-${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
