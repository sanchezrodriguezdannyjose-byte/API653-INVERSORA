import { withBaseUrl } from '../data/activitiesData';
import { PersonnelMember } from '../types/personnel';
import {
  DEFAULT_USER_PROFILES,
  OrderStatus,
  UserProfile,
} from '../types/fieldState';

const ACTIVE_USER_STORAGE_KEY = 'sgm_api653_active_user_id_v1';
const USER_MODULE_SEEN_STORAGE_KEY = 'sgm_api653_user_module_seen_v1';

export type UserModuleSeenMap = Record<string, string>; // key: `${userId}::${moduleId}` -> ISO timestamp

export interface InAppPushNotification {
  id: string;
  otCode: string;
  tank: string;
  title: string;
  previousStatus: OrderStatus;
  newStatus: OrderStatus;
  assigneeId: string;
  assigneeName: string;
  updatedAt: string;
}

export function buildUserDirectory(roster: PersonnelMember[]): UserProfile[] {
  const byId = new Map<string, UserProfile>();
  DEFAULT_USER_PROFILES.forEach((u) => byId.set(u.id, u));

  roster.forEach((member) => {
    const existing = byId.get(member.id);
    if (existing) {
      byId.set(member.id, {
        ...existing,
        name: member.fullName,
        roleLabel: member.cargoEspecifico || existing.roleLabel,
      });
    } else {
      byId.set(member.id, {
        id: member.id,
        name: member.fullName,
        roleLabel: member.cargoEspecifico || member.especialidad,
        specialtyNote: `${member.level} · ${member.assignedTank}`,
      });
    }
  });

  return Array.from(byId.values());
}

export function loadActiveUserId(): string {
  try {
    const raw = window.localStorage.getItem(ACTIVE_USER_STORAGE_KEY);
    if (raw && raw.trim().length > 0) return raw.trim();
  } catch {
    // Ignore storage read errors
  }
  return DEFAULT_USER_PROFILES[0].id;
}

export function saveActiveUserId(userId: string): void {
  try {
    window.localStorage.setItem(ACTIVE_USER_STORAGE_KEY, userId);
  } catch {
    // Ignore storage write errors
  }
}

export function loadUserModuleSeenMap(): UserModuleSeenMap {
  try {
    const raw = window.localStorage.getItem(USER_MODULE_SEEN_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    if (parsed && typeof parsed === 'object') {
      return parsed as UserModuleSeenMap;
    }
  } catch {
    // Ignore parse/storage errors
  }
  return {};
}

export function saveUserModuleSeenMap(map: UserModuleSeenMap): void {
  try {
    window.localStorage.setItem(USER_MODULE_SEEN_STORAGE_KEY, JSON.stringify(map));
  } catch {
    // Ignore storage errors
  }
}

export function getBrowserPushPermission(): NotificationPermission | 'unsupported' {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  return window.Notification.permission;
}

export async function requestBrowserPushPermission(): Promise<
  NotificationPermission | 'unsupported'
> {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  try {
    const result = await window.Notification.requestPermission();
    return result;
  } catch {
    return getBrowserPushPermission();
  }
}

export async function dispatchSystemPushNotification(
  item: InAppPushNotification
): Promise<void> {
  if (typeof window === 'undefined' || !('Notification' in window)) return;
  if (window.Notification.permission !== 'granted') return;

  const title = `OT ${item.otCode} · ${item.newStatus}`;
  const body = `${item.tank} (${item.assigneeName}): ${item.previousStatus} → ${item.newStatus} — ${item.title}`;

  const iconUrl = withBaseUrl('pwa-192x192.png');

  try {
    if ('serviceWorker' in navigator) {
      const reg = await navigator.serviceWorker.getRegistration();
      if (reg && typeof reg.showNotification === 'function') {
        await reg.showNotification(title, {
          body,
          icon: iconUrl,
          badge: iconUrl,
          tag: `ot-status-${item.otCode}`,
        });
        return;
      }
    }
    new window.Notification(title, {
      body,
      icon: iconUrl,
      tag: `ot-status-${item.otCode}`,
    });
  } catch {
    // Graceful silent fallback when running inside restricted iframe
  }
}

export function formatShortRelativeOrClock(isoStr: string): string {
  const ms = Date.parse(isoStr);
  if (Number.isNaN(ms)) return isoStr;
  const diffSec = Math.max(0, Math.floor((Date.now() - ms) / 1000));
  if (diffSec < 60) return 'hace instantes';
  if (diffSec < 3600) return `hace ${Math.floor(diffSec / 60)} min`;
  if (diffSec < 86400) return `hace ${Math.floor(diffSec / 3600)} h`;
  const d = new Date(ms);
  const dd = String(d.getDate()).padStart(2, '0');
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const hh = String(d.getHours()).padStart(2, '0');
  const min = String(d.getMinutes()).padStart(2, '0');
  return `${dd}/${mm} ${hh}:${min}`;
}
