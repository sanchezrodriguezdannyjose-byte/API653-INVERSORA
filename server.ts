import crypto from 'crypto';
import fs from 'fs';
import http from 'http';
import os from 'os';
import path from 'path';
import zlib from 'zlib';
import express, { type Request, type Response } from 'express';
import { WebSocketServer, WebSocket } from 'ws';

interface StoredTransferSession {
  sessionId: string;
  tokenHash: string;
  createdAt: string;
  expiresAt: string;
  expiresAtMs: number;
  sizeBytes: number;
  packageId: string;
  payload: unknown;
}

const PORT = Number(process.env.PORT) || 3000;
const SESSION_TTL_MS = 24 * 60 * 60 * 1000; // 24 hours
const MAX_SESSIONS = 60;
const SESSION_ID_REGEX = /^[a-f0-9]{16,32}$/;
const SESSIONS_DIR = path.resolve(os.tmpdir(), 'sgm_api653_qr_sessions');
const DEPLOY_AUTH_FILE = path.resolve(os.tmpdir(), 'sgm_api653_deploy_auth.json');
const TESTIGOS_AUTH_FILE = path.resolve(os.tmpdir(), 'sgm_api653_testigos_auth.json');
const DEPLOY_TOKEN_TTL_MS = 2 * 60 * 60 * 1000; // 2 hours
const DEPLOY_SESSION_SECRET = process.env.DEPLOY_SESSION_SECRET
  ? crypto.createHash('sha256').update(process.env.DEPLOY_SESSION_SECRET).digest()
  : crypto.randomBytes(32);

interface StoredDeployAuth {
  saltHex: string;
  hashHex: string;
  createdAt: string;
}

const memorySessions = new Map<string, StoredTransferSession>();
const authAttemptsByIp = new Map<string, { count: number; resetAtMs: number }>();

function checkAuthRateLimit(ip: string): boolean {
  const now = Date.now();
  const existing = authAttemptsByIp.get(ip);
  if (!existing || existing.resetAtMs <= now) {
    authAttemptsByIp.set(ip, { count: 1, resetAtMs: now + 5 * 60 * 1000 });
    return true;
  }
  if (existing.count >= 12) {
    return false;
  }
  existing.count += 1;
  return true;
}

function getEnvDeployPasscode(): string {
  return (process.env.DEPLOY_ADMIN_PASSCODE || '').trim();
}

function getEnvTestigosPasscode(): string {
  return (process.env.TESTIGOS_ACCESS_PASSCODE || '').trim();
}

function loadClaimedAuthFile(filePath: string): StoredDeployAuth | null {
  try {
    if (!fs.existsSync(filePath)) return null;
    const raw = fs.readFileSync(filePath, 'utf8');
    const parsed = JSON.parse(raw) as Partial<StoredDeployAuth>;
    if (
      parsed &&
      typeof parsed.saltHex === 'string' &&
      typeof parsed.hashHex === 'string' &&
      parsed.saltHex.length >= 16 &&
      parsed.hashHex.length === 128
    ) {
      return parsed as StoredDeployAuth;
    }
    return null;
  } catch {
    return null;
  }
}

function loadClaimedDeployAuth(): StoredDeployAuth | null {
  return loadClaimedAuthFile(DEPLOY_AUTH_FILE);
}

function loadClaimedTestigosAuth(): StoredDeployAuth | null {
  return loadClaimedAuthFile(TESTIGOS_AUTH_FILE);
}

function verifyPasscodeAgainstEnv(candidate: string, envPasscode: string): boolean {
  const a = crypto.createHash('sha256').update(candidate, 'utf8').digest();
  const b = crypto.createHash('sha256').update(envPasscode, 'utf8').digest();
  return crypto.timingSafeEqual(a, b);
}

function verifyPasscodeAgainstClaimed(candidate: string, claimed: StoredDeployAuth): boolean {
  const derived = crypto.scryptSync(candidate, claimed.saltHex, 64);
  const stored = Buffer.from(claimed.hashHex, 'hex');
  if (derived.length !== stored.length) return false;
  return crypto.timingSafeEqual(derived, stored);
}

function signScopedSessionToken(scope: 'github_deploy_export' | 'testigos_valuacion'): string {
  const payload = Buffer.from(
    JSON.stringify({
      scope,
      iat: Date.now(),
      exp: Date.now() + DEPLOY_TOKEN_TTL_MS,
      jti: crypto.randomBytes(8).toString('hex'),
    }),
    'utf8'
  ).toString('base64url');
  const sig = crypto
    .createHmac('sha256', DEPLOY_SESSION_SECRET)
    .update(payload)
    .digest('base64url');
  return `${payload}.${sig}`;
}

function verifyScopedSessionToken(
  token: string,
  expectedScope: 'github_deploy_export' | 'testigos_valuacion'
): boolean {
  if (!token || typeof token !== 'string') return false;
  const parts = token.split('.');
  if (parts.length !== 2) return false;
  const [payloadB64, sigB64] = parts;
  if (!payloadB64 || !sigB64) return false;

  const expectedSig = crypto
    .createHmac('sha256', DEPLOY_SESSION_SECRET)
    .update(payloadB64)
    .digest('base64url');
  const a = Buffer.from(sigB64, 'utf8');
  const b = Buffer.from(expectedSig, 'utf8');
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return false;
  }

  try {
    const decoded = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8')) as {
      scope?: string;
      exp?: number;
    };
    if (decoded.scope !== expectedScope) return false;
    if (typeof decoded.exp !== 'number' || decoded.exp <= Date.now()) return false;
    return true;
  } catch {
    return false;
  }
}

function signDeploySessionToken(): string {
  return signScopedSessionToken('github_deploy_export');
}

function verifyDeploySessionToken(token: string): boolean {
  return verifyScopedSessionToken(token, 'github_deploy_export');
}

function signTestigosSessionToken(): string {
  return signScopedSessionToken('testigos_valuacion');
}

function verifyTestigosSessionToken(token: string): boolean {
  return verifyScopedSessionToken(token, 'testigos_valuacion');
}

function extractBearerToken(req: Request): string {
  const authHeader = req.headers.authorization;
  if (typeof authHeader === 'string' && authHeader.startsWith('Bearer ')) {
    return authHeader.slice(7).trim();
  }
  return '';
}

interface ExportedZipFileMeta {
  relativePath: string;
  sizeBytes: number;
}

interface BuiltZipResult {
  buffer: Buffer;
  files: ExportedZipFileMeta[];
  totalUncompressedBytes: number;
}

const ZIP_EXCLUDED_DIRS = new Set([
  'node_modules',
  'dist',
  'dev-dist',
  '.git',
  '.aistudio',
  '.next',
  '.vite',
  '.cache',
  'coverage',
]);

const ZIP_EXCLUDED_FILES = new Set(['.DS_Store', 'Thumbs.db']);

const ZIP_ALREADY_COMPRESSED_EXT = new Set([
  '.png',
  '.jpg',
  '.jpeg',
  '.webp',
  '.gif',
  '.pdf',
  '.zip',
  '.woff',
  '.woff2',
]);

const ZIP_CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n += 1) {
    let c = n;
    for (let k = 0; k < 8; k += 1) {
      c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[n] = c >>> 0;
  }
  return table;
})();

function computeZipCrc32(buf: Buffer): number {
  let crc = 0xffffffff;
  for (let i = 0; i < buf.length; i += 1) {
    crc = ZIP_CRC_TABLE[(crc ^ buf[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function getZipDosDateTime(date: Date): { dosTime: number; dosDate: number } {
  const year = Math.max(1980, date.getFullYear());
  const month = date.getMonth() + 1;
  const day = date.getDate();
  const hours = date.getHours();
  const minutes = date.getMinutes();
  const seconds = Math.floor(date.getSeconds() / 2);

  const dosTime = ((hours & 0x1f) << 11) | ((minutes & 0x3f) << 5) | (seconds & 0x1f);
  const dosDate = (((year - 1980) & 0x7f) << 9) | ((month & 0x0f) << 5) | (day & 0x1f);
  return { dosTime, dosDate };
}

function shouldSkipZipFile(fileName: string): boolean {
  if (ZIP_EXCLUDED_FILES.has(fileName)) return true;
  if (fileName.endsWith('.log')) return true;
  if (fileName.startsWith('.env') && fileName !== '.env.example') return true;
  return false;
}

function collectWorkspaceFilesForZip(
  rootDir: string,
  currentDir: string,
  collected: ExportedZipFileMeta[]
): void {
  const entries = fs.readdirSync(currentDir, { withFileTypes: true });
  entries.sort((a, b) => a.name.localeCompare(b.name));

  for (const entry of entries) {
    if (entry.isSymbolicLink()) continue;

    const fullPath = path.resolve(currentDir, entry.name);
    if (!fullPath.startsWith(rootDir + path.sep)) continue;

    if (entry.isDirectory()) {
      if (ZIP_EXCLUDED_DIRS.has(entry.name)) continue;
      collectWorkspaceFilesForZip(rootDir, fullPath, collected);
    } else if (entry.isFile()) {
      if (shouldSkipZipFile(entry.name)) continue;
      const stat = fs.statSync(fullPath);
      const rel = path.relative(rootDir, fullPath).split(path.sep).join('/');
      collected.push({
        relativePath: rel,
        sizeBytes: stat.size,
      });
    }
  }
}

function listExportableProjectFiles(rootDirInput: string): ExportedZipFileMeta[] {
  const rootDir = path.resolve(rootDirInput);
  const files: ExportedZipFileMeta[] = [];
  collectWorkspaceFilesForZip(rootDir, rootDir, files);
  return files;
}

function buildProjectExportZip(rootDirInput: string): BuiltZipResult {
  const rootDir = path.resolve(rootDirInput);
  const files = listExportableProjectFiles(rootDir);

  const localParts: Buffer[] = [];
  const centralParts: Buffer[] = [];
  let offset = 0;
  let totalUncompressedBytes = 0;

  for (const fileMeta of files) {
    const resolved = path.resolve(rootDir, fileMeta.relativePath);
    if (!resolved.startsWith(rootDir + path.sep)) continue;

    const rawData = fs.readFileSync(resolved);
    const stat = fs.statSync(resolved);
    totalUncompressedBytes += rawData.length;

    const ext = path.extname(fileMeta.relativePath).toLowerCase();
    const useStore = ZIP_ALREADY_COMPRESSED_EXT.has(ext) || rawData.length === 0;
    const method = useStore ? 0 : 8;
    const compressedData = useStore ? rawData : zlib.deflateRawSync(rawData, { level: 6 });

    const crc = computeZipCrc32(rawData);
    const { dosTime, dosDate } = getZipDosDateTime(stat.mtime);
    const nameBuf = Buffer.from(fileMeta.relativePath, 'utf8');

    const localHeader = Buffer.alloc(30 + nameBuf.length);
    localHeader.writeUInt32LE(0x04034b50, 0);
    localHeader.writeUInt16LE(20, 4);
    localHeader.writeUInt16LE(0x0800, 6);
    localHeader.writeUInt16LE(method, 8);
    localHeader.writeUInt16LE(dosTime, 10);
    localHeader.writeUInt16LE(dosDate, 12);
    localHeader.writeUInt32LE(crc, 14);
    localHeader.writeUInt32LE(compressedData.length, 18);
    localHeader.writeUInt32LE(rawData.length, 22);
    localHeader.writeUInt16LE(nameBuf.length, 26);
    localHeader.writeUInt16LE(0, 28);
    nameBuf.copy(localHeader, 30);

    localParts.push(localHeader, compressedData);

    const centralHeader = Buffer.alloc(46 + nameBuf.length);
    centralHeader.writeUInt32LE(0x02014b50, 0);
    centralHeader.writeUInt16LE(20, 4);
    centralHeader.writeUInt16LE(20, 6);
    centralHeader.writeUInt16LE(0x0800, 8);
    centralHeader.writeUInt16LE(method, 10);
    centralHeader.writeUInt16LE(dosTime, 12);
    centralHeader.writeUInt16LE(dosDate, 14);
    centralHeader.writeUInt32LE(crc, 16);
    centralHeader.writeUInt32LE(compressedData.length, 20);
    centralHeader.writeUInt32LE(rawData.length, 24);
    centralHeader.writeUInt16LE(nameBuf.length, 28);
    centralHeader.writeUInt16LE(0, 30);
    centralHeader.writeUInt16LE(0, 32);
    centralHeader.writeUInt16LE(0, 34);
    centralHeader.writeUInt16LE(0, 36);
    centralHeader.writeUInt32LE(0, 38);
    centralHeader.writeUInt32LE(offset, 42);
    nameBuf.copy(centralHeader, 46);

    centralParts.push(centralHeader);
    offset += localHeader.length + compressedData.length;
  }

  const centralDirBuf = Buffer.concat(centralParts);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(0, 4);
  eocd.writeUInt16LE(0, 6);
  eocd.writeUInt16LE(files.length, 8);
  eocd.writeUInt16LE(files.length, 10);
  eocd.writeUInt32LE(centralDirBuf.length, 12);
  eocd.writeUInt32LE(offset, 16);
  eocd.writeUInt16LE(0, 20);

  return {
    buffer: Buffer.concat([...localParts, centralDirBuf, eocd]),
    files,
    totalUncompressedBytes,
  };
}

function ensureSessionsDir(): void {
  try {
    if (!fs.existsSync(SESSIONS_DIR)) {
      fs.mkdirSync(SESSIONS_DIR, { recursive: true, mode: 0o700 });
    }
  } catch {
    // Fallback gracefully to in-memory storage if tmpdir write is restricted
  }
}

function resolveSafeSessionPath(sessionId: string): string | null {
  if (!SESSION_ID_REGEX.test(sessionId)) return null;
  const target = path.resolve(SESSIONS_DIR, `${sessionId}.json`);
  if (!target.startsWith(SESSIONS_DIR + path.sep)) {
    return null;
  }
  return target;
}

function hashToken(rawToken: string): string {
  return crypto.createHash('sha256').update(rawToken).digest('hex');
}

function verifyTokenTimingSafe(rawToken: string, expectedHash: string): boolean {
  if (!rawToken || typeof rawToken !== 'string') return false;
  const candidateHash = hashToken(rawToken);
  const a = Buffer.from(candidateHash, 'utf8');
  const b = Buffer.from(expectedHash, 'utf8');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

function cleanupExpiredSessions(): void {
  const now = Date.now();
  for (const [id, session] of memorySessions.entries()) {
    if (session.expiresAtMs <= now) {
      memorySessions.delete(id);
      const filePath = resolveSafeSessionPath(id);
      if (filePath && fs.existsSync(filePath)) {
        try {
          fs.unlinkSync(filePath);
        } catch {
          // Ignore file unlink failure
        }
      }
    }
  }
}

function saveSessionRecord(record: StoredTransferSession): void {
  cleanupExpiredSessions();
  if (memorySessions.size >= MAX_SESSIONS) {
    const oldestKey = memorySessions.keys().next().value;
    if (oldestKey) {
      memorySessions.delete(oldestKey);
      const oldPath = resolveSafeSessionPath(oldestKey);
      if (oldPath && fs.existsSync(oldPath)) {
        try {
          fs.unlinkSync(oldPath);
        } catch {
          // Ignore unlink failure
        }
      }
    }
  }

  memorySessions.set(record.sessionId, record);

  ensureSessionsDir();
  const safePath = resolveSafeSessionPath(record.sessionId);
  if (safePath) {
    try {
      fs.writeFileSync(safePath, JSON.stringify(record), { mode: 0o600 });
    } catch {
      // In-memory store remains active even if tmp file write fails
    }
  }
}

function loadSessionRecord(sessionId: string): StoredTransferSession | null {
  const mem = memorySessions.get(sessionId);
  if (mem) {
    if (mem.expiresAtMs <= Date.now()) {
      cleanupExpiredSessions();
      return null;
    }
    return mem;
  }

  const safePath = resolveSafeSessionPath(sessionId);
  if (!safePath || !fs.existsSync(safePath)) return null;
  try {
    const raw = fs.readFileSync(safePath, 'utf8');
    const parsed = JSON.parse(raw) as StoredTransferSession;
    if (!parsed || parsed.expiresAtMs <= Date.now()) {
      fs.unlinkSync(safePath);
      return null;
    }
    memorySessions.set(sessionId, parsed);
    return parsed;
  } catch {
    return null;
  }
}

interface CommMessageRecord {
  id: string;
  clientMsgId?: string;
  roomId: string;
  senderId: string;
  senderName: string;
  senderRole: string;
  text: string;
  otRef?: string;
  tankRef?: string;
  kind: 'text' | 'system' | 'call_invite';
  createdAtIso: string;
}

interface CommRoomRecord {
  id: string;
  title: string;
  subtitle: string;
  jitsiRoomName: string;
  messages: CommMessageRecord[];
  createdAtIso: string;
}

interface ConnectedCommClient {
  clientId: string;
  roomId: string;
  userName: string;
  role: string;
  deviceType: 'Móvil' | 'Escritorio';
  inVideoCall: boolean;
  joinedAtIso: string;
  ws: WebSocket;
}

const COMM_ROOMS_FILE = path.resolve(os.tmpdir(), 'sgm_api653_comm_rooms.json');
const MAX_COMM_MESSAGES_PER_ROOM = 250;

const DEFAULT_COMM_ROOMS: Array<{
  id: string;
  title: string;
  subtitle: string;
}> = [
  {
    id: 'general-campana',
    title: 'Sala General Campaña API 653',
    subtitle: 'Coordinación integral Planta Guatire (T-23-01 a T-23-08)',
  },
  {
    id: 'cuadrilla-diesel-01-02',
    title: 'Cuadrilla Diésel (T-23-01 / T-23-02)',
    subtitle: 'Frente techos cónicos Diésel, permisos SIAHO y soldadura',
  },
  {
    id: 'cuadrilla-gasolina-03-05',
    title: 'Cuadrilla Gasolina A (T-23-03 / T-23-04 / T-23-05)',
    subtitle: 'Frente techos flotantes, sellos, inspección END y recubrimientos',
  },
  {
    id: 'cuadrilla-gasolina-06-07-08',
    title: 'Cuadrilla Gasolina B & Recup. (T-23-06 a T-23-08)',
    subtitle: 'Frente flotantes, tanque recuperación, fondo anular y pruebas',
  },
  {
    id: 'siaho-qaqc',
    title: 'Supervisión SIAHO & QA/QC',
    subtitle: 'Permisos IR-S, atmósferas, LOTO, MTR 3.1 y liberación FME',
  },
];

const LEGACY_COMM_ROOM_IDS = new Set(['cuadrilla-t2303', 'cuadrilla-t2208', 'cuadrilla-t2209']);

function sanitizeRoomId(raw: string): string {
  const cleaned = String(raw || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9-_]/g, '-')
    .replace(/-+/g, '-')
    .slice(0, 48);
  return cleaned || 'general-campana';
}

function buildJitsiRoomSlug(roomId: string): string {
  const clean = sanitizeRoomId(roomId).replace(/[^a-z0-9]/g, '');
  return `SGMAPI653Inversora${clean || 'General'}`;
}

function loadCommRoomsMap(): Map<string, CommRoomRecord> {
  const map = new Map<string, CommRoomRecord>();
  const nowIso = new Date().toISOString();

  DEFAULT_COMM_ROOMS.forEach((def) => {
    map.set(def.id, {
      id: def.id,
      title: def.title,
      subtitle: def.subtitle,
      jitsiRoomName: buildJitsiRoomSlug(def.id),
      messages: [
        {
          id: `sys-init-${def.id}`,
          roomId: def.id,
          senderId: 'system',
          senderName: 'Centro de Comunicaciones SGM',
          senderRole: 'Sistema',
          text: `Canal activo (${def.title}). Puede conversar en tiempo real por chat o iniciar videollamada grupal desde móvil o escritorio.`,
          kind: 'system',
          createdAtIso: nowIso,
        },
      ],
      createdAtIso: nowIso,
    });
  });

  try {
    if (fs.existsSync(COMM_ROOMS_FILE)) {
      const raw = fs.readFileSync(COMM_ROOMS_FILE, 'utf8');
      const parsed = JSON.parse(raw) as Record<string, CommRoomRecord>;
      if (parsed && typeof parsed === 'object') {
        Object.entries(parsed).forEach(([id, rec]) => {
          if (LEGACY_COMM_ROOM_IDS.has(id)) return;
          if (rec && typeof rec.id === 'string' && Array.isArray(rec.messages)) {
            const defaultDef = DEFAULT_COMM_ROOMS.find((d) => d.id === id);
            map.set(id, {
              ...rec,
              title: defaultDef ? defaultDef.title : rec.title,
              subtitle: defaultDef ? defaultDef.subtitle : rec.subtitle,
              jitsiRoomName: rec.jitsiRoomName || buildJitsiRoomSlug(id),
              messages: rec.messages.slice(-MAX_COMM_MESSAGES_PER_ROOM),
            });
          }
        });
      }
    }
  } catch {
    // Keep default rooms if persisted file is corrupted
  }
  return map;
}

const commRooms = loadCommRoomsMap();
const commClients = new Map<string, ConnectedCommClient>();

function persistCommRooms(): void {
  try {
    const obj: Record<string, CommRoomRecord> = {};
    commRooms.forEach((val, key) => {
      obj[key] = val;
    });
    fs.writeFileSync(COMM_ROOMS_FILE, JSON.stringify(obj), { mode: 0o600 });
  } catch {
    // Keep running in memory if tmpdir is read-only
  }
}

function getOrCreateCommRoom(roomIdRaw: string, customTitle?: string): CommRoomRecord {
  const roomId = sanitizeRoomId(roomIdRaw);
  const existing = commRooms.get(roomId);
  if (existing) return existing;

  const nowIso = new Date().toISOString();
  const title = (customTitle || `Sala ${roomId}`).trim().slice(0, 60);
  const created: CommRoomRecord = {
    id: roomId,
    title,
    subtitle: 'Canal operativo de coordinación de cuadrilla',
    jitsiRoomName: buildJitsiRoomSlug(roomId),
    messages: [
      {
        id: `sys-init-${roomId}-${Date.now()}`,
        roomId,
        senderId: 'system',
        senderName: 'Centro de Comunicaciones SGM',
        senderRole: 'Sistema',
        text: `Canal "${title}" creado y disponible para chat en línea y videollamadas.`,
        kind: 'system',
        createdAtIso: nowIso,
      },
    ],
    createdAtIso: nowIso,
  };
  commRooms.set(roomId, created);
  persistCommRooms();
  return created;
}

function getRoomParticipants(roomId: string) {
  const list: Array<{
    clientId: string;
    userName: string;
    role: string;
    deviceType: 'Móvil' | 'Escritorio';
    inVideoCall: boolean;
    joinedAtIso: string;
  }> = [];
  commClients.forEach((client) => {
    if (client.roomId === roomId && client.ws.readyState === WebSocket.OPEN) {
      list.push({
        clientId: client.clientId,
        userName: client.userName,
        role: client.role,
        deviceType: client.deviceType,
        inVideoCall: client.inVideoCall,
        joinedAtIso: client.joinedAtIso,
      });
    }
  });
  return list;
}

function broadcastToCommRoom(roomId: string, payload: unknown, excludeClientId?: string): void {
  const serialized = JSON.stringify(payload);
  commClients.forEach((client) => {
    if (
      client.roomId === roomId &&
      client.clientId !== excludeClientId &&
      client.ws.readyState === WebSocket.OPEN
    ) {
      client.ws.send(serialized);
    }
  });
}

function appendRoomMessage(
  room: CommRoomRecord,
  input: Omit<CommMessageRecord, 'id' | 'createdAtIso'>
): { message: CommMessageRecord; duplicate: boolean } {
  if (input.clientMsgId) {
    const existing = room.messages.find((m) => m.clientMsgId === input.clientMsgId);
    if (existing) {
      return { message: existing, duplicate: true };
    }
  }

  const msg: CommMessageRecord = {
    ...input,
    id: `msg-${Date.now()}-${crypto.randomBytes(4).toString('hex')}`,
    createdAtIso: new Date().toISOString(),
  };
  room.messages.push(msg);
  if (room.messages.length > MAX_COMM_MESSAGES_PER_ROOM) {
    room.messages = room.messages.slice(-MAX_COMM_MESSAGES_PER_ROOM);
  }
  persistCommRooms();
  return { message: msg, duplicate: false };
}

/* ============================================================================
 * MULTI-USER AREA ACCOUNTS & REAL-TIME ONLINE WORKSPACE (/ws/area-sync)
 * ============================================================================ */
type ServerAreaId =
  | 'direccion'
  | 'planificacion'
  | 'procura'
  | 'siaho'
  | 'reportes'
  | 'operaciones';

type ServerAreaRecordStatus =
  | 'Borrador'
  | 'En Progreso'
  | 'Completado'
  | 'Requiere Revisión';

const VALID_SERVER_AREAS = new Set<ServerAreaId>([
  'direccion',
  'planificacion',
  'procura',
  'siaho',
  'reportes',
  'operaciones',
]);

const VALID_RECORD_STATUSES = new Set<ServerAreaRecordStatus>([
  'Borrador',
  'En Progreso',
  'Completado',
  'Requiere Revisión',
]);

interface StoredAreaUser {
  id: string;
  username: string;
  fullName: string;
  roleTitle: string;
  primaryArea: ServerAreaId;
  allowedAreas: ServerAreaId[];
  isAdmin: boolean;
  active: boolean;
  linkedProfileId: string;
  saltHex?: string;
  hashHex?: string;
  createdAtIso: string;
  lastLoginAtIso?: string;
}

interface AreaEditHistoryItem {
  editedAtIso: string;
  editorUserId: string;
  editorName: string;
  summary: string;
}

interface StoredAreaWorkspaceRecord {
  id: string;
  clientMutationId?: string;
  areaId: ServerAreaId;
  authorUserId: string;
  authorName: string;
  authorRole: string;
  title: string;
  activityType: string;
  tankRef: string;
  otRef: string;
  dateYmd: string;
  status: ServerAreaRecordStatus;
  progressPct: number;
  hoursSpent: number;
  summary: string;
  findingsOrNotes: string;
  correctiveActions: string;
  revision: number;
  createdAtIso: string;
  updatedAtIso: string;
  updatedByName: string;
  editHistory: AreaEditHistoryItem[];
}

interface ConnectedAreaSyncClient {
  clientId: string;
  userId?: string;
  userName: string;
  areaLabel: string;
  deviceType: 'Móvil' | 'Escritorio';
  connectedAtIso: string;
  ws: WebSocket;
}

const AREA_USERS_FILE = path.resolve(os.tmpdir(), 'sgm_api653_area_users.json');
const AREA_RECORDS_FILE = path.resolve(os.tmpdir(), 'sgm_api653_area_records.json');
const AREA_TOKEN_TTL_MS = 12 * 60 * 60 * 1000; // 12 hours
const AREA_SESSION_SECRET = process.env.AREA_AUTH_SESSION_SECRET
  ? crypto.createHash('sha256').update(process.env.AREA_AUTH_SESSION_SECRET).digest()
  : crypto.randomBytes(32);

const SEEDED_AREA_USER_PROFILES: Array<Omit<StoredAreaUser, 'createdAtIso'>> = [
  {
    id: 'PER-001',
    username: 'danny.sanchez',
    fullName: 'Ing. Danny José Sánchez Rodríguez',
    roleTitle: 'Residencia Técnica / Administrador Maestro',
    primaryArea: 'direccion',
    allowedAreas: ['direccion', 'planificacion', 'procura', 'siaho', 'reportes', 'operaciones'],
    isAdmin: true,
    active: true,
    linkedProfileId: 'PER-001',
  },
  {
    id: 'USR-PLAN',
    username: 'planificacion.sgm',
    fullName: 'Coordinador de Planificación EDT',
    roleTitle: 'Planificación, Cronograma y Seguimiento OT',
    primaryArea: 'planificacion',
    allowedAreas: ['planificacion'],
    isAdmin: false,
    active: true,
    linkedProfileId: 'PER-001',
  },
  {
    id: 'USR-PROC',
    username: 'procura.sgm',
    fullName: 'Coordinador de Procura y Materiales',
    roleTitle: 'Procura Normativa, Consumibles y Compras',
    primaryArea: 'procura',
    allowedAreas: ['procura'],
    isAdmin: false,
    active: true,
    linkedProfileId: 'USR-PROC',
  },
  {
    id: 'USR-SIAHO',
    username: 'siaho.sgm',
    fullName: 'Supervisor SIAHO / Seguridad',
    roleTitle: 'Seguridad Industrial, Atmósferas y EPP',
    primaryArea: 'siaho',
    allowedAreas: ['siaho'],
    isAdmin: false,
    active: true,
    linkedProfileId: 'USR-SIAHO',
  },
  {
    id: 'USR-QAQC',
    username: 'reportes.qaqc',
    fullName: 'Inspector QA/QC y Reportes',
    roleTitle: 'Reportes Correctivos, Lodos, END y Dosier',
    primaryArea: 'reportes',
    allowedAreas: ['reportes'],
    isAdmin: false,
    active: true,
    linkedProfileId: 'USR-QAQC',
  },
  {
    id: 'USR-MEC',
    username: 'campo.operaciones',
    fullName: 'Supervisor de Campo y Mecánica',
    roleTitle: 'Ejecución de Cuadrillas, Soldadura y SCADA',
    primaryArea: 'operaciones',
    allowedAreas: ['operaciones'],
    isAdmin: false,
    active: true,
    linkedProfileId: 'USR-MEC',
  },
];

function sanitizeAreaUser(u: StoredAreaUser) {
  return {
    id: u.id,
    username: u.username,
    fullName: u.fullName,
    roleTitle: u.roleTitle,
    primaryArea: u.primaryArea,
    allowedAreas: u.allowedAreas,
    isAdmin: u.isAdmin,
    active: u.active,
    hasPassword: Boolean(u.saltHex && u.hashHex),
    linkedProfileId: u.linkedProfileId,
    createdAtIso: u.createdAtIso,
    lastLoginAtIso: u.lastLoginAtIso,
  };
}

function loadAreaUsersMap(): Map<string, StoredAreaUser> {
  const map = new Map<string, StoredAreaUser>();
  const nowIso = new Date().toISOString();

  SEEDED_AREA_USER_PROFILES.forEach((seed) => {
    map.set(seed.id, {
      ...seed,
      createdAtIso: nowIso,
    });
  });

  try {
    if (fs.existsSync(AREA_USERS_FILE)) {
      const raw = fs.readFileSync(AREA_USERS_FILE, 'utf8');
      const parsed = JSON.parse(raw) as unknown;
      if (Array.isArray(parsed)) {
        parsed.forEach((entry) => {
          if (entry && typeof entry.id === 'string' && typeof entry.username === 'string') {
            const candidate = entry as StoredAreaUser;
            const filteredAreas = Array.isArray(candidate.allowedAreas)
              ? candidate.allowedAreas.filter((a): a is ServerAreaId => VALID_SERVER_AREAS.has(a))
              : ['operaciones' as ServerAreaId];
            map.set(candidate.id, {
              ...candidate,
              primaryArea: VALID_SERVER_AREAS.has(candidate.primaryArea)
                ? candidate.primaryArea
                : 'operaciones',
              allowedAreas: filteredAreas.length > 0 ? filteredAreas : ['operaciones'],
              active: candidate.active !== false,
            });
          }
        });
      }
    }
  } catch {
    // Keep default blueprints if file is unreadable
  }
  return map;
}

function loadAreaWorkspaceRecords(): StoredAreaWorkspaceRecord[] {
  try {
    if (fs.existsSync(AREA_RECORDS_FILE)) {
      const raw = fs.readFileSync(AREA_RECORDS_FILE, 'utf8');
      const parsed = JSON.parse(raw) as unknown;
      if (Array.isArray(parsed)) {
        return parsed as StoredAreaWorkspaceRecord[];
      }
    }
  } catch {
    // Return baseline initial entry below
  }

  const nowIso = '2026-11-30T18:30:00.000Z';
  return [
    {
      id: 'arearec-seed-tk2301-030',
      areaId: 'reportes',
      authorUserId: 'USR-QAQC',
      authorName: 'Inspector QA/QC y Reportes',
      authorRole: 'Reportes Correctivos, Lodos, END y Dosier',
      title: 'Reporte Diario REP-TK2301-030 · Movimiento de Lodos y Saneamiento',
      activityType: 'Reporte Diario de Saneamiento / Lodos',
      tankRef: 'Tanque 23-01',
      otRef: 'REP-TK2301-030',
      dateYmd: '2026-11-30',
      status: 'En Progreso',
      progressPct: 70,
      hoursSpent: 10,
      summary:
        'Extraídos 300,00 m³ de lodos (295,00 m³ evacuados a Palmoriche / 5,00 m³ en fosa). Remoción de fibra de vidrio al 70% con ventilación forzada continua.',
      findingsOrNotes:
        'Charla SIHO-A y permisología completadas al 100%. Personal con EPP reflectivo completo.',
      correctiveActions:
        'Completar traslado del 1,67% remanente en fosa (5,00 m³) y finalizar el 30% pendiente de fibra de vidrio.',
      revision: 2,
      createdAtIso: nowIso,
      updatedAtIso: nowIso,
      updatedByName: 'Ing. Danny José Sánchez Rodríguez',
      editHistory: [
        {
          editedAtIso: nowIso,
          editorUserId: 'PER-001',
          editorName: 'Ing. Danny José Sánchez Rodríguez',
          summary: 'Registro inicial consolidado desde reporte REP-TK2301-030 Rev. 02',
        },
      ],
    },
  ];
}

const areaUsersMap = loadAreaUsersMap();
let areaWorkspaceRecords = loadAreaWorkspaceRecords();
const areaSyncClients = new Map<string, ConnectedAreaSyncClient>();

function persistAreaUsers(): void {
  try {
    fs.writeFileSync(
      AREA_USERS_FILE,
      JSON.stringify(Array.from(areaUsersMap.values())),
      { mode: 0o600 }
    );
  } catch {
    // Keep running in memory if tmpdir is restricted
  }
}

function persistAreaRecords(): void {
  try {
    fs.writeFileSync(AREA_RECORDS_FILE, JSON.stringify(areaWorkspaceRecords), {
      mode: 0o600,
    });
  } catch {
    // Keep running in memory if tmpdir is restricted
  }
}

function hashUserPassword(password: string): { saltHex: string; hashHex: string } {
  const saltHex = crypto.randomBytes(16).toString('hex');
  const hashHex = crypto.scryptSync(password, saltHex, 64).toString('hex');
  return { saltHex, hashHex };
}

function verifyUserPassword(password: string, user: StoredAreaUser): boolean {
  if (!user.saltHex || !user.hashHex) return false;
  const derived = crypto.scryptSync(password, user.saltHex, 64);
  const stored = Buffer.from(user.hashHex, 'hex');
  if (derived.length !== stored.length) return false;
  return crypto.timingSafeEqual(derived, stored);
}

function signAreaSessionToken(user: StoredAreaUser): string {
  const payload = Buffer.from(
    JSON.stringify({
      scope: 'sgm_area_user',
      uid: user.id,
      iat: Date.now(),
      exp: Date.now() + AREA_TOKEN_TTL_MS,
      jti: crypto.randomBytes(8).toString('hex'),
    }),
    'utf8'
  ).toString('base64url');
  const sig = crypto
    .createHmac('sha256', AREA_SESSION_SECRET)
    .update(payload)
    .digest('base64url');
  return `${payload}.${sig}`;
}

function verifyAreaSessionToken(token: string): StoredAreaUser | null {
  if (!token || typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [payloadB64, sigB64] = parts;
  if (!payloadB64 || !sigB64) return null;

  const expectedSig = crypto
    .createHmac('sha256', AREA_SESSION_SECRET)
    .update(payloadB64)
    .digest('base64url');
  const a = Buffer.from(sigB64, 'utf8');
  const b = Buffer.from(expectedSig, 'utf8');
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;

  try {
    const decoded = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8')) as {
      scope?: string;
      uid?: string;
      exp?: number;
    };
    if (decoded.scope !== 'sgm_area_user' || !decoded.uid) return null;
    if (typeof decoded.exp !== 'number' || decoded.exp <= Date.now()) return null;
    const user = areaUsersMap.get(decoded.uid);
    if (!user || !user.active) return null;
    return user;
  } catch {
    return null;
  }
}

function getAuthenticatedAreaUser(req: Request): StoredAreaUser | null {
  const token = extractBearerToken(req);
  return verifyAreaSessionToken(token);
}

function getOnlineAreaPresenceList() {
  const list: Array<{
    clientId: string;
    userId?: string;
    userName: string;
    areaLabel: string;
    deviceType: 'Móvil' | 'Escritorio';
    connectedAtIso: string;
  }> = [];
  areaSyncClients.forEach((cli) => {
    if (cli.ws.readyState === WebSocket.OPEN) {
      list.push({
        clientId: cli.clientId,
        userId: cli.userId,
        userName: cli.userName,
        areaLabel: cli.areaLabel,
        deviceType: cli.deviceType,
        connectedAtIso: cli.connectedAtIso,
      });
    }
  });
  return list;
}

function broadcastAreaSync(payload: unknown): void {
  const serialized = JSON.stringify(payload);
  areaSyncClients.forEach((cli) => {
    if (cli.ws.readyState === WebSocket.OPEN) {
      cli.ws.send(serialized);
    }
  });
}

async function startServer(): Promise<void> {
  const app = express();
  const httpServer = http.createServer(app);
  const commWss = new WebSocketServer({ noServer: true });
  const areaSyncWss = new WebSocketServer({ noServer: true });

  httpServer.on('upgrade', (req, socket, head) => {
    try {
      const url = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
      if (url.pathname === '/ws/comm-hub') {
        commWss.handleUpgrade(req, socket, head, (ws) => {
          commWss.emit('connection', ws, req);
        });
      } else if (url.pathname === '/ws/area-sync') {
        areaSyncWss.handleUpgrade(req, socket, head, (ws) => {
          areaSyncWss.emit('connection', ws, req);
        });
      }
    } catch {
      socket.destroy();
    }
  });

  areaSyncWss.on('connection', (ws: WebSocket) => {
    let activeClientId = '';

    ws.on('message', (rawBuf) => {
      try {
        const data = JSON.parse(String(rawBuf)) as Record<string, unknown>;
        const type = typeof data.type === 'string' ? data.type : '';
        if (type === 'area:hello') {
          const clientId =
            typeof data.clientId === 'string' && data.clientId.trim()
              ? data.clientId.trim().slice(0, 64)
              : `acli-${crypto.randomBytes(6).toString('hex')}`;
          const verifiedUser =
            typeof data.token === 'string' ? verifyAreaSessionToken(data.token) : null;
          activeClientId = clientId;
          areaSyncClients.set(clientId, {
            clientId,
            userId: verifiedUser?.id,
            userName: verifiedUser
              ? verifiedUser.fullName
              : typeof data.userName === 'string' && data.userName.trim()
                ? data.userName.trim().slice(0, 64)
                : 'Visitante en Línea',
            areaLabel: verifiedUser
              ? verifiedUser.primaryArea
              : typeof data.areaLabel === 'string' && data.areaLabel.trim()
                ? data.areaLabel.trim().slice(0, 32)
                : 'consulta',
            deviceType: data.deviceType === 'Móvil' ? 'Móvil' : 'Escritorio',
            connectedAtIso: new Date().toISOString(),
            ws,
          });

          ws.send(
            JSON.stringify({
              type: 'area:init',
              users: Array.from(areaUsersMap.values()).map(sanitizeAreaUser),
              records: areaWorkspaceRecords,
              presence: getOnlineAreaPresenceList(),
            })
          );

          broadcastAreaSync({
            type: 'presence:update',
            presence: getOnlineAreaPresenceList(),
          });
        }
      } catch {
        // Ignore malformed WS payloads
      }
    });

    ws.on('close', () => {
      if (!activeClientId) return;
      areaSyncClients.delete(activeClientId);
      broadcastAreaSync({
        type: 'presence:update',
        presence: getOnlineAreaPresenceList(),
      });
    });
  });

  commWss.on('connection', (ws: WebSocket) => {
    let activeClientId = '';

    ws.on('message', (rawBuf) => {
      try {
        const data = JSON.parse(String(rawBuf)) as Record<string, unknown>;
        const type = typeof data.type === 'string' ? data.type : '';

        if (type === 'room:join') {
          const roomId = sanitizeRoomId(String(data.roomId || 'general-campana'));
          const customTitle =
            typeof data.roomTitle === 'string' ? data.roomTitle : undefined;
          const room = getOrCreateCommRoom(roomId, customTitle);
          const clientId =
            typeof data.clientId === 'string' && data.clientId.trim()
              ? data.clientId.trim().slice(0, 64)
              : `cli-${crypto.randomBytes(6).toString('hex')}`;
          const userName =
            typeof data.userName === 'string' && data.userName.trim()
              ? data.userName.trim().slice(0, 64)
              : 'Técnico de Campo';
          const role =
            typeof data.role === 'string' && data.role.trim()
              ? data.role.trim().slice(0, 48)
              : 'Cuadrilla';
          const deviceType = data.deviceType === 'Móvil' ? 'Móvil' : 'Escritorio';
          const inVideoCall = Boolean(data.inVideoCall);

          // Remove from previous room if switching
          const prev = activeClientId ? commClients.get(activeClientId) : undefined;
          const prevRoomId = prev?.roomId;

          activeClientId = clientId;
          commClients.set(clientId, {
            clientId,
            roomId: room.id,
            userName,
            role,
            deviceType,
            inVideoCall,
            joinedAtIso: new Date().toISOString(),
            ws,
          });

          if (prevRoomId && prevRoomId !== room.id) {
            broadcastToCommRoom(prevRoomId, {
              type: 'presence:update',
              roomId: prevRoomId,
              participants: getRoomParticipants(prevRoomId),
            });
          }

          ws.send(
            JSON.stringify({
              type: 'room:state',
              clientId,
              room: {
                id: room.id,
                title: room.title,
                subtitle: room.subtitle,
                jitsiRoomName: room.jitsiRoomName,
                messages: room.messages,
              },
              participants: getRoomParticipants(room.id),
              rooms: Array.from(commRooms.values()).map((r) => ({
                id: r.id,
                title: r.title,
                subtitle: r.subtitle,
                jitsiRoomName: r.jitsiRoomName,
                onlineCount: getRoomParticipants(r.id).length,
                messageCount: r.messages.length,
              })),
            })
          );

          broadcastToCommRoom(room.id, {
            type: 'presence:update',
            roomId: room.id,
            participants: getRoomParticipants(room.id),
          });
          return;
        }

        const client = activeClientId ? commClients.get(activeClientId) : undefined;
        if (!client) return;

        if (type === 'chat:send') {
          const text = typeof data.text === 'string' ? data.text.trim().slice(0, 2000) : '';
          if (!text) return;
          const room = getOrCreateCommRoom(client.roomId);
          const otRef =
            typeof data.otRef === 'string' && data.otRef.trim()
              ? data.otRef.trim().slice(0, 32)
              : undefined;
          const tankRef =
            typeof data.tankRef === 'string' && data.tankRef.trim()
              ? data.tankRef.trim().slice(0, 16)
              : undefined;
          const kind = data.kind === 'call_invite' ? 'call_invite' : 'text';
          const clientMsgId =
            typeof data.clientMsgId === 'string'
              ? data.clientMsgId.slice(0, 64)
              : undefined;

          const { message, duplicate } = appendRoomMessage(room, {
            clientMsgId,
            roomId: room.id,
            senderId: client.clientId,
            senderName: client.userName,
            senderRole: client.role,
            text,
            otRef,
            tankRef,
            kind,
          });

          if (!duplicate) {
            broadcastToCommRoom(room.id, {
              type: 'chat:message',
              roomId: room.id,
              message,
            });
          } else {
            ws.send(
              JSON.stringify({
                type: 'chat:message',
                roomId: room.id,
                message,
              })
            );
          }
          return;
        }

        if (type === 'call:status') {
          client.inVideoCall = Boolean(data.inVideoCall);
          broadcastToCommRoom(client.roomId, {
            type: 'presence:update',
            roomId: client.roomId,
            participants: getRoomParticipants(client.roomId),
          });
          return;
        }

        if (type === 'webrtc:signal') {
          const targetClientId =
            typeof data.targetClientId === 'string' ? data.targetClientId : '';
          const target = commClients.get(targetClientId);
          if (target && target.roomId === client.roomId && target.ws.readyState === WebSocket.OPEN) {
            target.ws.send(
              JSON.stringify({
                type: 'webrtc:signal',
                fromClientId: client.clientId,
                fromUserName: client.userName,
                signal: data.signal,
              })
            );
          }
        }
      } catch {
        // Ignore malformed WS payloads
      }
    });

    ws.on('close', () => {
      if (!activeClientId) return;
      const client = commClients.get(activeClientId);
      commClients.delete(activeClientId);
      if (client) {
        broadcastToCommRoom(client.roomId, {
          type: 'presence:update',
          roomId: client.roomId,
          participants: getRoomParticipants(client.roomId),
        });
      }
    });
  });

  app.use(express.json({ limit: '25mb' }));

  // Communications Center HTTP endpoints (initial list + HTTP fallback when WS unavailable)
  app.get('/api/comm/rooms', (_req: Request, res: Response) => {
    const rooms = Array.from(commRooms.values()).map((r) => ({
      id: r.id,
      title: r.title,
      subtitle: r.subtitle,
      jitsiRoomName: r.jitsiRoomName,
      onlineCount: getRoomParticipants(r.id).length,
      messageCount: r.messages.length,
    }));
    res.status(200).json({ ok: true, rooms });
  });

  app.get('/api/comm/rooms/:roomId', (req: Request, res: Response) => {
    const room = getOrCreateCommRoom(String(req.params.roomId || 'general-campana'));
    res.status(200).json({
      ok: true,
      room: {
        id: room.id,
        title: room.title,
        subtitle: room.subtitle,
        jitsiRoomName: room.jitsiRoomName,
        messages: room.messages,
      },
      participants: getRoomParticipants(room.id),
    });
  });

  app.post('/api/comm/rooms/:roomId/messages', (req: Request, res: Response) => {
    const room = getOrCreateCommRoom(
      String(req.params.roomId || 'general-campana'),
      typeof req.body?.roomTitle === 'string' ? req.body.roomTitle : undefined
    );
    const text = typeof req.body?.text === 'string' ? req.body.text.trim().slice(0, 2000) : '';
    if (!text) {
      res.status(400).json({ ok: false, error: 'El mensaje no puede estar vacío.' });
      return;
    }
    const senderName =
      typeof req.body?.senderName === 'string' && req.body.senderName.trim()
        ? req.body.senderName.trim().slice(0, 64)
        : 'Técnico de Campo';
    const senderRole =
      typeof req.body?.senderRole === 'string' && req.body.senderRole.trim()
        ? req.body.senderRole.trim().slice(0, 48)
        : 'Cuadrilla';
    const senderId =
      typeof req.body?.senderId === 'string' && req.body.senderId.trim()
        ? req.body.senderId.trim().slice(0, 64)
        : `http-${crypto.randomBytes(4).toString('hex')}`;

    const { message, duplicate } = appendRoomMessage(room, {
      clientMsgId: typeof req.body?.clientMsgId === 'string' ? req.body.clientMsgId : undefined,
      roomId: room.id,
      senderId,
      senderName,
      senderRole,
      text,
      otRef: typeof req.body?.otRef === 'string' ? req.body.otRef.slice(0, 32) : undefined,
      tankRef: typeof req.body?.tankRef === 'string' ? req.body.tankRef.slice(0, 16) : undefined,
      kind: req.body?.kind === 'call_invite' ? 'call_invite' : 'text',
    });

    if (!duplicate) {
      broadcastToCommRoom(room.id, {
        type: 'chat:message',
        roomId: room.id,
        message,
      });
    }

    res.status(201).json({ ok: true, message });
  });

  app.post('/api/qr-transfer', (req: Request, res: Response) => {
    try {
      const body = req.body as { payload?: unknown } | null;
      const pkg = body?.payload as Record<string, unknown> | undefined;

      if (
        !pkg ||
        typeof pkg !== 'object' ||
        Array.isArray(pkg) ||
        typeof pkg.packageId !== 'string' ||
        !pkg.records ||
        typeof pkg.records !== 'object'
      ) {
        res.status(400).json({
          ok: false,
          error: 'Paquete de transferencia inválido o incompleto.',
        });
        return;
      }

      const serialized = JSON.stringify(pkg);
      const sizeBytes = Buffer.byteLength(serialized, 'utf8');
      if (sizeBytes > 24 * 1024 * 1024) {
        res.status(413).json({
          ok: false,
          error: 'El paquete excede el límite temporal permitido (24 MB).',
        });
        return;
      }

      const sessionId = crypto.randomBytes(12).toString('hex');
      const accessToken = crypto.randomBytes(16).toString('hex');
      const nowMs = Date.now();
      const expiresAtMs = nowMs + SESSION_TTL_MS;

      const record: StoredTransferSession = {
        sessionId,
        tokenHash: hashToken(accessToken),
        createdAt: new Date(nowMs).toISOString(),
        expiresAt: new Date(expiresAtMs).toISOString(),
        expiresAtMs,
        sizeBytes,
        packageId: String(pkg.packageId).slice(0, 64),
        payload: pkg,
      };

      saveSessionRecord(record);

      res.status(201).json({
        ok: true,
        sessionId,
        accessToken,
        expiresAt: record.expiresAt,
        sizeBytes,
      });
    } catch {
      res.status(500).json({
        ok: false,
        error: 'No se pudo almacenar la sesión temporal de transferencia QR.',
      });
    }
  });

  app.get('/api/qr-transfer/:sessionId', (req: Request, res: Response) => {
    const rawId = String(req.params.sessionId || '');
    if (!SESSION_ID_REGEX.test(rawId)) {
      res.status(400).json({
        ok: false,
        error: 'Código de sesión QR con formato inválido.',
      });
      return;
    }

    const record = loadSessionRecord(rawId);
    if (!record) {
      res.status(404).json({
        ok: false,
        error: 'La sesión QR no existe o ha expirado (vigencia 24h). Genere un nuevo QR.',
      });
      return;
    }

    const authHeader = req.headers.authorization;
    const bearerToken =
      typeof authHeader === 'string' && authHeader.startsWith('Bearer ')
        ? authHeader.slice(7).trim()
        : '';
    const queryToken = typeof req.query.token === 'string' ? req.query.token.trim() : '';
    const providedToken = bearerToken || queryToken;

    if (!verifyTokenTimingSafe(providedToken, record.tokenHash)) {
      res.status(401).json({
        ok: false,
        error: 'Token de acceso de sesión QR inválido o no autorizado.',
      });
      return;
    }

    res.status(200).json({
      ok: true,
      sessionId: record.sessionId,
      packageId: record.packageId,
      createdAt: record.createdAt,
      expiresAt: record.expiresAt,
      sizeBytes: record.sizeBytes,
      payload: record.payload,
    });
  });

  // Deploy & Workspace Export Auth Routes
  app.get('/api/deploy-auth/status', (_req: Request, res: Response) => {
    const envPass = getEnvDeployPasscode();
    const claimed = loadClaimedDeployAuth();
    const mode = envPass
      ? 'configured_env'
      : claimed
        ? 'configured_claimed'
        : 'needs_claim';
    res.status(200).json({
      ok: true,
      mode,
    });
  });

  app.post('/api/deploy-auth/claim', (req: Request, res: Response) => {
    const clientIp = req.ip || 'unknown';
    if (!checkAuthRateLimit(clientIp)) {
      res.status(429).json({
        ok: false,
        error: 'Demasiados intentos. Espera unos minutos antes de reintentar.',
      });
      return;
    }

    if (getEnvDeployPasscode() || loadClaimedDeployAuth()) {
      res.status(409).json({
        ok: false,
        error: 'La clave de administración ya fue configurada.',
      });
      return;
    }

    const body = req.body as { passcode?: unknown } | null;
    const rawPasscode = typeof body?.passcode === 'string' ? body.passcode.trim() : '';
    if (rawPasscode.length < 4 || rawPasscode.length > 64) {
      res.status(400).json({
        ok: false,
        error: 'La clave debe tener entre 4 y 64 caracteres.',
      });
      return;
    }

    try {
      const saltHex = crypto.randomBytes(16).toString('hex');
      const hashHex = crypto.scryptSync(rawPasscode, saltHex, 64).toString('hex');
      const record: StoredDeployAuth = {
        saltHex,
        hashHex,
        createdAt: new Date().toISOString(),
      };
      fs.writeFileSync(DEPLOY_AUTH_FILE, JSON.stringify(record), {
        mode: 0o600,
        flag: 'wx',
      });
      const token = signDeploySessionToken();
      res.status(201).json({
        ok: true,
        token,
      });
    } catch {
      res.status(409).json({
        ok: false,
        error: 'No se pudo registrar la clave inicial (ya existe o no hay permisos).',
      });
    }
  });

  app.post('/api/deploy-auth/verify', (req: Request, res: Response) => {
    const clientIp = req.ip || 'unknown';
    if (!checkAuthRateLimit(clientIp)) {
      res.status(429).json({
        ok: false,
        error: 'Demasiados intentos fallidos. Espera unos minutos.',
      });
      return;
    }

    const body = req.body as { passcode?: unknown } | null;
    const rawPasscode = typeof body?.passcode === 'string' ? body.passcode.trim() : '';
    if (!rawPasscode || rawPasscode.length > 64) {
      res.status(400).json({
        ok: false,
        error: 'Ingresa una clave válida.',
      });
      return;
    }

    const envPass = getEnvDeployPasscode();
    if (envPass) {
      if (!verifyPasscodeAgainstEnv(rawPasscode, envPass)) {
        res.status(401).json({
          ok: false,
          error: 'Clave incorrecta. Verifica la clave e intenta nuevamente.',
        });
        return;
      }
      res.status(200).json({
        ok: true,
        token: signDeploySessionToken(),
      });
      return;
    }

    const claimed = loadClaimedDeployAuth();
    if (!claimed) {
      res.status(409).json({
        ok: false,
        error: 'Aún no se ha configurado la clave inicial.',
      });
      return;
    }

    if (!verifyPasscodeAgainstClaimed(rawPasscode, claimed)) {
      res.status(401).json({
        ok: false,
        error: 'Clave incorrecta. Verifica la clave e intenta nuevamente.',
      });
      return;
    }

    res.status(200).json({
      ok: true,
      token: signDeploySessionToken(),
    });
  });

  // Testigos Fotográficos PDVSA Module Access Control Routes
  app.get('/api/testigos-auth/status', (_req: Request, res: Response) => {
    const envPass = getEnvTestigosPasscode();
    const claimed = loadClaimedTestigosAuth();
    const mode = envPass
      ? 'configured_env'
      : claimed
        ? 'configured_claimed'
        : 'needs_claim';
    res.status(200).json({
      ok: true,
      mode,
    });
  });

  app.post('/api/testigos-auth/claim', (req: Request, res: Response) => {
    const clientIp = req.ip || 'unknown';
    if (!checkAuthRateLimit(clientIp)) {
      res.status(429).json({
        ok: false,
        error: 'Demasiados intentos. Espera unos minutos antes de reintentar.',
      });
      return;
    }

    if (getEnvTestigosPasscode() || loadClaimedTestigosAuth()) {
      res.status(409).json({
        ok: false,
        error: 'La clave de acceso del módulo ya fue configurada.',
      });
      return;
    }

    const body = req.body as { passcode?: unknown } | null;
    const rawPasscode = typeof body?.passcode === 'string' ? body.passcode.trim() : '';
    if (rawPasscode.length < 4 || rawPasscode.length > 64) {
      res.status(400).json({
        ok: false,
        error: 'La clave debe tener entre 4 y 64 caracteres.',
      });
      return;
    }

    try {
      const saltHex = crypto.randomBytes(16).toString('hex');
      const hashHex = crypto.scryptSync(rawPasscode, saltHex, 64).toString('hex');
      const record: StoredDeployAuth = {
        saltHex,
        hashHex,
        createdAt: new Date().toISOString(),
      };
      fs.writeFileSync(TESTIGOS_AUTH_FILE, JSON.stringify(record), {
        mode: 0o600,
        flag: 'wx',
      });
      const token = signTestigosSessionToken();
      res.status(201).json({
        ok: true,
        token,
      });
    } catch {
      res.status(409).json({
        ok: false,
        error: 'No se pudo registrar la clave inicial (ya existe o no hay permisos).',
      });
    }
  });

  app.post('/api/testigos-auth/verify', (req: Request, res: Response) => {
    const clientIp = req.ip || 'unknown';
    if (!checkAuthRateLimit(clientIp)) {
      res.status(429).json({
        ok: false,
        error: 'Demasiados intentos fallidos. Espera unos minutos.',
      });
      return;
    }

    const body = req.body as { passcode?: unknown } | null;
    const rawPasscode = typeof body?.passcode === 'string' ? body.passcode.trim() : '';
    if (!rawPasscode || rawPasscode.length > 64) {
      res.status(400).json({
        ok: false,
        error: 'Ingresa una clave de acceso válida.',
      });
      return;
    }

    const envPass = getEnvTestigosPasscode();
    if (envPass) {
      if (!verifyPasscodeAgainstEnv(rawPasscode, envPass)) {
        res.status(401).json({
          ok: false,
          error: 'Clave incorrecta. Verifica la clave e intenta nuevamente.',
        });
        return;
      }
      res.status(200).json({
        ok: true,
        token: signTestigosSessionToken(),
      });
      return;
    }

    const claimed = loadClaimedTestigosAuth();
    if (!claimed) {
      res.status(409).json({
        ok: false,
        error: 'Aún no se ha configurado la clave inicial.',
      });
      return;
    }

    if (!verifyPasscodeAgainstClaimed(rawPasscode, claimed)) {
      res.status(401).json({
        ok: false,
        error: 'Clave incorrecta. Verifica la clave e intenta nuevamente.',
      });
      return;
    }

    res.status(200).json({
      ok: true,
      token: signTestigosSessionToken(),
    });
  });

  app.get('/api/testigos-auth/session', (req: Request, res: Response) => {
    const token = extractBearerToken(req);
    if (!verifyTestigosSessionToken(token)) {
      res.status(401).json({
        ok: false,
        error: 'Sesión bloqueada o expirada.',
      });
      return;
    }
    res.status(200).json({ ok: true });
  });

  app.get('/api/export-project-manifest', (req: Request, res: Response) => {
    const token = extractBearerToken(req);
    if (!verifyDeploySessionToken(token)) {
      res.status(401).json({
        ok: false,
        error: 'Sesión no autorizada. Desbloquea el panel con la clave primero.',
      });
      return;
    }

    try {
      const rootDir = path.resolve(process.cwd());
      const files = listExportableProjectFiles(rootDir);
      const totalBytes = files.reduce((sum, f) => sum + f.sizeBytes, 0);
      res.status(200).json({
        ok: true,
        fileCount: files.length,
        totalBytes,
        files,
      });
    } catch {
      res.status(500).json({
        ok: false,
        error: 'No se pudo listar el contenido del proyecto.',
      });
    }
  });

  app.get('/api/export-project-zip', (req: Request, res: Response) => {
    const token = extractBearerToken(req);
    if (!verifyDeploySessionToken(token)) {
      res.status(401).json({
        ok: false,
        error: 'Sesión no autorizada. Desbloquea el panel con la clave primero.',
      });
      return;
    }

    try {
      const rootDir = path.resolve(process.cwd());
      const result = buildProjectExportZip(rootDir);
      const stamp = new Date().toISOString().slice(0, 10);
      res.setHeader('Content-Type', 'application/zip');
      res.setHeader(
        'Content-Disposition',
        `attachment; filename="API653-INVERSORA-export-${stamp}.zip"`
      );
      res.setHeader('Cache-Control', 'no-store');
      res.setHeader('X-Export-File-Count', String(result.files.length));
      res.status(200).send(result.buffer);
    } catch {
      res.status(500).json({
        ok: false,
        error: 'Error al generar el paquete ZIP del proyecto.',
      });
    }
  });

  // Cloud Run Healthchecks & Publish Preflight Diagnostics
  const handleHealthResponse = (_req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store');
    res.status(200).json({
      ok: true,
      status: 'healthy',
      uptimeSec: Math.round(process.uptime()),
      memoryRssMb: Math.round((process.memoryUsage().rss / (1024 * 1024)) * 10) / 10,
      nodeEnv: process.env.NODE_ENV || 'development',
      port: PORT,
    });
  };
  app.get('/api/health', handleHealthResponse);
  app.get('/healthz', handleHealthResponse);

  app.get('/api/deploy-preflight', (_req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store');
    try {
      const rootDir = path.resolve(process.cwd());
      const calcDirStats = (dirPath: string) => {
        if (!fs.existsSync(dirPath)) return { bytes: 0, files: 0 };
        let bytes = 0;
        let files = 0;
        const walk = (curr: string) => {
          const entries = fs.readdirSync(curr, { withFileTypes: true });
          for (const entry of entries) {
            if (entry.isSymbolicLink()) continue;
            const full = path.resolve(curr, entry.name);
            if (!full.startsWith(rootDir + path.sep)) continue;
            if (entry.isDirectory()) {
              if (entry.name === 'node_modules' || entry.name === '.git') continue;
              walk(full);
            } else if (entry.isFile()) {
              bytes += fs.statSync(full).size;
              files += 1;
            }
          }
        };
        walk(dirPath);
        return { bytes, files };
      };

      const srcStats = calcDirStats(path.join(rootDir, 'src'));
      const publicStats = calcDirStats(path.join(rootDir, 'public'));
      const distStats = calcDirStats(path.join(rootDir, 'dist'));
      const devDistStats = calcDirStats(path.join(rootDir, 'dev-dist'));
      const projectSourceFiles = listExportableProjectFiles(rootDir);
      const sourceBundleBytes = projectSourceFiles.reduce((sum, f) => sum + f.sizeBytes, 0);
      const hasDockerIgnore = fs.existsSync(path.join(rootDir, '.dockerignore'));
      const hasGcloudIgnore = fs.existsSync(path.join(rootDir, '.gcloudignore'));
      const hasDistIndex = fs.existsSync(path.join(rootDir, 'dist', 'index.html'));
      const limitBytes = 250 * 1024 * 1024;
      const warnBytes = 180 * 1024 * 1024;

      const heavyAssets = projectSourceFiles
        .filter((f) => f.sizeBytes >= 1024 * 1024)
        .sort((a, b) => b.sizeBytes - a.sizeBytes)
        .slice(0, 6);

      const avisos: Array<{
        id: string;
        severity: 'ok' | 'warning' | 'critical';
        title: string;
        detail: string;
      }> = [];

      if (sourceBundleBytes >= limitBytes) {
        avisos.push({
          id: 'quota_250mb',
          severity: 'critical',
          title: 'El proyecto supera el límite de 250 MB para Cloud Run',
          detail:
            'Reduzca archivos pesados en public/ o src/assets antes de publicar en Google AI Studio para evitar "Failed to update Cloud Run service".',
        });
      } else if (sourceBundleBytes >= warnBytes) {
        avisos.push({
          id: 'quota_warn',
          severity: 'warning',
          title: 'Tamaño del paquete acercándose al límite de 250 MB',
          detail:
            'El código y activos superan 180 MB; evite subir videos o PDFs sin comprimir antes de publicar.',
        });
      } else {
        avisos.push({
          id: 'quota_ok',
          severity: 'ok',
          title: 'Tamaño del paquete dentro de la cuota Cloud Run (< 250 MB)',
          detail: `Código fuente y activos suman ${(sourceBundleBytes / (1024 * 1024)).toFixed(2)} MB (margen seguro respecto a 250 MB).`,
        });
      }

      if (!hasDockerIgnore || !hasGcloudIgnore) {
        avisos.push({
          id: 'ignore_missing',
          severity: 'warning',
          title: 'Falta archivo de exclusión (.dockerignore / .gcloudignore)',
          detail:
            'Sin exclusión de node_modules o dev-dist, la subida a Cloud Run puede exceder la cuota de 250 MB.',
        });
      } else {
        avisos.push({
          id: 'ignore_ok',
          severity: 'ok',
          title: 'Exclusiones Cloud Run activas (.dockerignore y .gcloudignore)',
          detail:
            'node_modules, dev-dist, logs y archivos locales quedan excluidos automáticamente del paquete de despliegue.',
        });
      }

      if (devDistStats.bytes > 0) {
        avisos.push({
          id: 'dev_dist_present',
          severity: hasDockerIgnore && hasGcloudIgnore ? 'ok' : 'warning',
          title:
            hasDockerIgnore && hasGcloudIgnore
              ? 'Carpeta dev-dist excluida automáticamente del despliegue'
              : 'Carpeta temporal dev-dist sin regla de exclusión',
          detail:
            hasDockerIgnore && hasGcloudIgnore
              ? `dev-dist (${(devDistStats.bytes / 1024).toFixed(0)} KB) está bloqueada por .dockerignore y .gcloudignore para no inflar la subida.`
              : 'Agregue dev-dist/ a .dockerignore y .gcloudignore antes de publicar.',
        });
      }

      const overallStatus = avisos.some((a) => a.severity === 'critical')
        ? 'critical'
        : avisos.some((a) => a.severity === 'warning')
          ? 'warning'
          : 'ok';

      res.status(200).json({
        ok: true,
        overallStatus,
        limitBytes,
        warnBytes,
        sourceBundleBytes,
        sourceFileCount: projectSourceFiles.length,
        srcBytes: srcStats.bytes,
        publicBytes: publicStats.bytes,
        distBytes: distStats.bytes,
        devDistBytes: devDistStats.bytes,
        hasDockerIgnore,
        hasGcloudIgnore,
        hasDistIndex,
        heavyAssets,
        nodeVersion: process.version,
        nodeEnv: process.env.NODE_ENV || 'development',
        uptimeSec: Math.round(process.uptime()),
        avisos,
      });
    } catch {
      res.status(500).json({
        ok: false,
        error: 'No se pudo completar el diagnóstico preventivo de despliegue.',
      });
    }
  });

  // Area User Accounts & Real-Time Online Workspace Routes
  app.get('/api/area-auth/users', (_req: Request, res: Response) => {
    res.status(200).json({
      ok: true,
      users: Array.from(areaUsersMap.values()).map(sanitizeAreaUser),
    });
  });

  app.get('/api/area-auth/me', (req: Request, res: Response) => {
    const user = getAuthenticatedAreaUser(req);
    if (!user) {
      res.status(401).json({
        ok: false,
        error: 'Sesión no válida o expirada. Inicie sesión con su usuario de área.',
      });
      return;
    }
    res.status(200).json({
      ok: true,
      user: sanitizeAreaUser(user),
    });
  });

  app.post('/api/area-auth/claim', (req: Request, res: Response) => {
    const clientIp = req.ip || 'unknown';
    if (!checkAuthRateLimit(clientIp)) {
      res.status(429).json({
        ok: false,
        error: 'Demasiados intentos. Espere unos minutos antes de reintentar.',
      });
      return;
    }

    const userId = typeof req.body?.userId === 'string' ? req.body.userId.trim() : '';
    const password = typeof req.body?.password === 'string' ? req.body.password.trim() : '';
    const customFullName =
      typeof req.body?.fullName === 'string' ? req.body.fullName.trim().slice(0, 80) : '';

    const user = areaUsersMap.get(userId);
    if (!user || !user.active) {
      res.status(404).json({ ok: false, error: 'Usuario de área no encontrado o inactivo.' });
      return;
    }
    if (user.saltHex && user.hashHex) {
      res.status(409).json({
        ok: false,
        error: 'Este usuario ya tiene clave personal registrada. Inicie sesión con su clave.',
      });
      return;
    }
    if (password.length < 4 || password.length > 64) {
      res.status(400).json({
        ok: false,
        error: 'La clave personal debe tener entre 4 y 64 caracteres.',
      });
      return;
    }

    const { saltHex, hashHex } = hashUserPassword(password);
    const updated: StoredAreaUser = {
      ...user,
      fullName: customFullName || user.fullName,
      saltHex,
      hashHex,
      lastLoginAtIso: new Date().toISOString(),
    };
    areaUsersMap.set(updated.id, updated);
    persistAreaUsers();

    const token = signAreaSessionToken(updated);
    broadcastAreaSync({
      type: 'users:updated',
      users: Array.from(areaUsersMap.values()).map(sanitizeAreaUser),
    });

    res.status(200).json({
      ok: true,
      user: sanitizeAreaUser(updated),
      token,
    });
  });

  app.post('/api/area-auth/login', (req: Request, res: Response) => {
    const clientIp = req.ip || 'unknown';
    if (!checkAuthRateLimit(clientIp)) {
      res.status(429).json({
        ok: false,
        error: 'Demasiados intentos fallidos. Espere unos minutos.',
      });
      return;
    }

    const identifier =
      typeof req.body?.userId === 'string' && req.body.userId.trim()
        ? req.body.userId.trim()
        : typeof req.body?.username === 'string'
          ? req.body.username.trim().toLowerCase()
          : '';
    const password = typeof req.body?.password === 'string' ? req.body.password.trim() : '';

    let matched: StoredAreaUser | undefined = areaUsersMap.get(identifier);
    if (!matched && identifier) {
      for (const candidate of areaUsersMap.values()) {
        if (candidate.username.toLowerCase() === identifier.toLowerCase()) {
          matched = candidate;
          break;
        }
      }
    }

    if (!matched || !matched.active) {
      res.status(401).json({
        ok: false,
        error: 'Usuario de área no encontrado o inactivo.',
      });
      return;
    }
    if (!matched.saltHex || !matched.hashHex) {
      res.status(409).json({
        ok: false,
        needsClaim: true,
        error: 'Este usuario aún no ha activado su clave personal. Active su clave primero.',
      });
      return;
    }
    if (!password || !verifyUserPassword(password, matched)) {
      res.status(401).json({
        ok: false,
        error: 'Clave personal incorrecta.',
      });
      return;
    }

    const updated: StoredAreaUser = {
      ...matched,
      lastLoginAtIso: new Date().toISOString(),
    };
    areaUsersMap.set(updated.id, updated);
    persistAreaUsers();

    const token = signAreaSessionToken(updated);
    res.status(200).json({
      ok: true,
      user: sanitizeAreaUser(updated),
      token,
    });
  });

  app.post('/api/area-auth/users', (req: Request, res: Response) => {
    const actor = getAuthenticatedAreaUser(req);
    if (!actor || !actor.isAdmin) {
      res.status(403).json({
        ok: false,
        error: 'Solo un usuario de Dirección / Administrador puede abrir nuevos usuarios.',
      });
      return;
    }

    const fullName =
      typeof req.body?.fullName === 'string' ? req.body.fullName.trim().slice(0, 80) : '';
    const rawUsername =
      typeof req.body?.username === 'string' ? req.body.username.trim().toLowerCase() : '';
    const roleTitle =
      typeof req.body?.roleTitle === 'string' ? req.body.roleTitle.trim().slice(0, 80) : '';
    const primaryArea = VALID_SERVER_AREAS.has(req.body?.primaryArea)
      ? (req.body.primaryArea as ServerAreaId)
      : 'operaciones';
    const rawAllowed = Array.isArray(req.body?.allowedAreas)
      ? (req.body.allowedAreas as unknown[]).filter(
          (a): a is ServerAreaId => typeof a === 'string' && VALID_SERVER_AREAS.has(a as ServerAreaId)
        )
      : [];
    const allowedAreas: ServerAreaId[] = Array.from(new Set([primaryArea, ...rawAllowed]));
    const isAdmin = Boolean(req.body?.isAdmin);
    const initialPassword =
      typeof req.body?.initialPassword === 'string' ? req.body.initialPassword.trim() : '';

    if (!fullName || !rawUsername) {
      res.status(400).json({
        ok: false,
        error: 'Indique nombre completo y usuario único de acceso.',
      });
      return;
    }

    const cleanUsername = rawUsername.replace(/[^a-z0-9._-]/g, '').slice(0, 40);
    if (cleanUsername.length < 3) {
      res.status(400).json({
        ok: false,
        error: 'El nombre de usuario debe tener al menos 3 caracteres alfanuméricos.',
      });
      return;
    }

    for (const existing of areaUsersMap.values()) {
      if (existing.username.toLowerCase() === cleanUsername) {
        res.status(409).json({
          ok: false,
          error: `Ya existe una cuenta con el usuario "${cleanUsername}".`,
        });
        return;
      }
    }

    if (initialPassword && (initialPassword.length < 4 || initialPassword.length > 64)) {
      res.status(400).json({
        ok: false,
        error: 'La clave inicial opcional debe tener entre 4 y 64 caracteres.',
      });
      return;
    }

    const id = `USR-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
    const creds = initialPassword ? hashUserPassword(initialPassword) : {};

    const created: StoredAreaUser = {
      id,
      username: cleanUsername,
      fullName,
      roleTitle: roleTitle || `Responsable de Área (${primaryArea})`,
      primaryArea,
      allowedAreas: isAdmin ? Array.from(VALID_SERVER_AREAS) : allowedAreas,
      isAdmin,
      active: true,
      linkedProfileId: id,
      ...creds,
      createdAtIso: new Date().toISOString(),
    };

    areaUsersMap.set(created.id, created);
    persistAreaUsers();

    broadcastAreaSync({
      type: 'users:updated',
      users: Array.from(areaUsersMap.values()).map(sanitizeAreaUser),
    });

    res.status(201).json({
      ok: true,
      user: sanitizeAreaUser(created),
    });
  });

  app.patch('/api/area-auth/users/:userId', (req: Request, res: Response) => {
    const actor = getAuthenticatedAreaUser(req);
    if (!actor || !actor.isAdmin) {
      res.status(403).json({
        ok: false,
        error: 'Solo un administrador de Dirección puede modificar cuentas de área.',
      });
      return;
    }

    const targetId = String(req.params.userId || '');
    const target = areaUsersMap.get(targetId);
    if (!target) {
      res.status(404).json({ ok: false, error: 'Usuario no encontrado.' });
      return;
    }

    const nextPrimaryArea = VALID_SERVER_AREAS.has(req.body?.primaryArea)
      ? (req.body.primaryArea as ServerAreaId)
      : target.primaryArea;
    const rawAllowed = Array.isArray(req.body?.allowedAreas)
      ? (req.body.allowedAreas as unknown[]).filter(
          (a): a is ServerAreaId => typeof a === 'string' && VALID_SERVER_AREAS.has(a as ServerAreaId)
        )
      : target.allowedAreas;
    const nextIsAdmin =
      typeof req.body?.isAdmin === 'boolean' && target.id !== 'PER-001'
        ? req.body.isAdmin
        : target.isAdmin;
    const nextActive =
      typeof req.body?.active === 'boolean' && target.id !== 'PER-001'
        ? req.body.active
        : target.active;
    const resetPassword = Boolean(req.body?.resetPassword);

    const updated: StoredAreaUser = {
      ...target,
      fullName:
        typeof req.body?.fullName === 'string' && req.body.fullName.trim()
          ? req.body.fullName.trim().slice(0, 80)
          : target.fullName,
      roleTitle:
        typeof req.body?.roleTitle === 'string' && req.body.roleTitle.trim()
          ? req.body.roleTitle.trim().slice(0, 80)
          : target.roleTitle,
      primaryArea: nextPrimaryArea,
      allowedAreas: nextIsAdmin
        ? Array.from(VALID_SERVER_AREAS)
        : Array.from(new Set([nextPrimaryArea, ...rawAllowed])),
      isAdmin: nextIsAdmin,
      active: nextActive,
      ...(resetPassword ? { saltHex: undefined, hashHex: undefined } : {}),
    };

    areaUsersMap.set(updated.id, updated);
    persistAreaUsers();

    broadcastAreaSync({
      type: 'users:updated',
      users: Array.from(areaUsersMap.values()).map(sanitizeAreaUser),
    });

    res.status(200).json({
      ok: true,
      user: sanitizeAreaUser(updated),
    });
  });

  app.get('/api/area-workspace/records', (_req: Request, res: Response) => {
    res.status(200).json({
      ok: true,
      records: areaWorkspaceRecords,
      presence: getOnlineAreaPresenceList(),
    });
  });

  app.post('/api/area-workspace/records', (req: Request, res: Response) => {
    const actor = getAuthenticatedAreaUser(req);
    if (!actor) {
      res.status(401).json({
        ok: false,
        error: 'Debe iniciar sesión con su usuario personal de área para registrar.',
      });
      return;
    }

    const areaId = VALID_SERVER_AREAS.has(req.body?.areaId)
      ? (req.body.areaId as ServerAreaId)
      : actor.primaryArea;

    if (!actor.isAdmin && !actor.allowedAreas.includes(areaId)) {
      res.status(403).json({
        ok: false,
        error: `Su usuario no tiene permiso de escritura en el área "${areaId}".`,
      });
      return;
    }

    const clientMutationId =
      typeof req.body?.clientMutationId === 'string'
        ? req.body.clientMutationId.trim().slice(0, 64)
        : undefined;
    if (clientMutationId) {
      const existing = areaWorkspaceRecords.find(
        (r) => r.clientMutationId === clientMutationId
      );
      if (existing) {
        res.status(200).json({ ok: true, record: existing });
        return;
      }
    }

    const title = typeof req.body?.title === 'string' ? req.body.title.trim().slice(0, 140) : '';
    if (!title) {
      res.status(400).json({
        ok: false,
        error: 'El título de la actividad o reporte no puede estar vacío.',
      });
      return;
    }

    const status = VALID_RECORD_STATUSES.has(req.body?.status)
      ? (req.body.status as ServerAreaRecordStatus)
      : 'En Progreso';
    const rawPct = Number(req.body?.progressPct);
    const progressPct = Number.isFinite(rawPct)
      ? Math.max(0, Math.min(100, Math.round(rawPct)))
      : status === 'Completado'
        ? 100
        : 0;
    const rawHours = Number(req.body?.hoursSpent);
    const hoursSpent =
      Number.isFinite(rawHours) && rawHours >= 0 ? Math.round(rawHours * 10) / 10 : 0;

    const nowIso = new Date().toISOString();
    const record: StoredAreaWorkspaceRecord = {
      id: `arearec-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
      clientMutationId,
      areaId,
      authorUserId: actor.id,
      authorName: actor.fullName,
      authorRole: actor.roleTitle,
      title,
      activityType:
        typeof req.body?.activityType === 'string' && req.body.activityType.trim()
          ? req.body.activityType.trim().slice(0, 80)
          : 'Parte Diario de Área',
      tankRef:
        typeof req.body?.tankRef === 'string' && req.body.tankRef.trim()
          ? req.body.tankRef.trim().slice(0, 32)
          : 'Multitanque',
      otRef:
        typeof req.body?.otRef === 'string' ? req.body.otRef.trim().slice(0, 40) : '',
      dateYmd:
        typeof req.body?.dateYmd === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(req.body.dateYmd)
          ? req.body.dateYmd
          : nowIso.slice(0, 10),
      status,
      progressPct,
      hoursSpent,
      summary:
        typeof req.body?.summary === 'string' ? req.body.summary.trim().slice(0, 2000) : '',
      findingsOrNotes:
        typeof req.body?.findingsOrNotes === 'string'
          ? req.body.findingsOrNotes.trim().slice(0, 2000)
          : '',
      correctiveActions:
        typeof req.body?.correctiveActions === 'string'
          ? req.body.correctiveActions.trim().slice(0, 1200)
          : '',
      revision: 1,
      createdAtIso: nowIso,
      updatedAtIso: nowIso,
      updatedByName: actor.fullName,
      editHistory: [
        {
          editedAtIso: nowIso,
          editorUserId: actor.id,
          editorName: actor.fullName,
          summary: 'Creación inicial en línea',
        },
      ],
    };

    areaWorkspaceRecords = [record, ...areaWorkspaceRecords].slice(0, 500);
    persistAreaRecords();

    broadcastAreaSync({
      type: 'record:created',
      record,
    });

    res.status(201).json({ ok: true, record });
  });

  app.patch('/api/area-workspace/records/:recordId', (req: Request, res: Response) => {
    const actor = getAuthenticatedAreaUser(req);
    if (!actor) {
      res.status(401).json({
        ok: false,
        error: 'Sesión requerida para editar registros en línea.',
      });
      return;
    }

    const recordId = String(req.params.recordId || '');
    const idx = areaWorkspaceRecords.findIndex((r) => r.id === recordId);
    if (idx === -1) {
      res.status(404).json({ ok: false, error: 'Registro no encontrado.' });
      return;
    }

    const existing = areaWorkspaceRecords[idx];
    const canEdit =
      actor.isAdmin ||
      existing.authorUserId === actor.id ||
      actor.allowedAreas.includes(existing.areaId);

    if (!canEdit) {
      res.status(403).json({
        ok: false,
        error: 'No tiene permiso para editar registros de esta área o autor.',
      });
      return;
    }

    const nextStatus = VALID_RECORD_STATUSES.has(req.body?.status)
      ? (req.body.status as ServerAreaRecordStatus)
      : existing.status;
    const rawPct = Number(req.body?.progressPct);
    const nextPct =
      req.body?.progressPct !== undefined && Number.isFinite(rawPct)
        ? Math.max(0, Math.min(100, Math.round(rawPct)))
        : existing.progressPct;
    const rawHours = Number(req.body?.hoursSpent);
    const nextHours =
      req.body?.hoursSpent !== undefined && Number.isFinite(rawHours) && rawHours >= 0
        ? Math.round(rawHours * 10) / 10
        : existing.hoursSpent;

    const nowIso = new Date().toISOString();
    const editNote =
      typeof req.body?.editSummary === 'string' && req.body.editSummary.trim()
        ? req.body.editSummary.trim().slice(0, 140)
        : `Actualización (${nextStatus} · ${nextPct}%)`;

    const updated: StoredAreaWorkspaceRecord = {
      ...existing,
      title:
        typeof req.body?.title === 'string' && req.body.title.trim()
          ? req.body.title.trim().slice(0, 140)
          : existing.title,
      activityType:
        typeof req.body?.activityType === 'string' && req.body.activityType.trim()
          ? req.body.activityType.trim().slice(0, 80)
          : existing.activityType,
      tankRef:
        typeof req.body?.tankRef === 'string' && req.body.tankRef.trim()
          ? req.body.tankRef.trim().slice(0, 32)
          : existing.tankRef,
      otRef:
        typeof req.body?.otRef === 'string'
          ? req.body.otRef.trim().slice(0, 40)
          : existing.otRef,
      dateYmd:
        typeof req.body?.dateYmd === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(req.body.dateYmd)
          ? req.body.dateYmd
          : existing.dateYmd,
      status: nextStatus,
      progressPct: nextPct,
      hoursSpent: nextHours,
      summary:
        typeof req.body?.summary === 'string'
          ? req.body.summary.trim().slice(0, 2000)
          : existing.summary,
      findingsOrNotes:
        typeof req.body?.findingsOrNotes === 'string'
          ? req.body.findingsOrNotes.trim().slice(0, 2000)
          : existing.findingsOrNotes,
      correctiveActions:
        typeof req.body?.correctiveActions === 'string'
          ? req.body.correctiveActions.trim().slice(0, 1200)
          : existing.correctiveActions,
      revision: existing.revision + 1,
      updatedAtIso: nowIso,
      updatedByName: actor.fullName,
      editHistory: [
        {
          editedAtIso: nowIso,
          editorUserId: actor.id,
          editorName: actor.fullName,
          summary: editNote,
        },
        ...existing.editHistory,
      ].slice(0, 20),
    };

    areaWorkspaceRecords[idx] = updated;
    persistAreaRecords();

    broadcastAreaSync({
      type: 'record:updated',
      record: updated,
    });

    res.status(200).json({ ok: true, record: updated });
  });

  app.delete('/api/area-workspace/records/:recordId', (req: Request, res: Response) => {
    const actor = getAuthenticatedAreaUser(req);
    if (!actor) {
      res.status(401).json({
        ok: false,
        error: 'Sesión requerida para eliminar registros.',
      });
      return;
    }

    const recordId = String(req.params.recordId || '');
    const existing = areaWorkspaceRecords.find((r) => r.id === recordId);
    if (!existing) {
      res.status(200).json({ ok: true, deletedId: recordId });
      return;
    }

    if (!actor.isAdmin && existing.authorUserId !== actor.id) {
      res.status(403).json({
        ok: false,
        error: 'Solo el autor personal o Dirección puede eliminar este registro.',
      });
      return;
    }

    areaWorkspaceRecords = areaWorkspaceRecords.filter((r) => r.id !== recordId);
    persistAreaRecords();

    broadcastAreaSync({
      type: 'record:deleted',
      recordId,
    });

    res.status(200).json({ ok: true, deletedId: recordId });
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: process.env.DISABLE_HMR !== 'true',
        ws: {
          server: httpServer,
        },
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`SGM API 653 server listening on port ${PORT}`);
  });

  let shuttingDown = false;
  const gracefulShutdown = (signal: string) => {
    if (shuttingDown) return;
    shuttingDown = true;
    console.log(`Received ${signal}, closing WebSocket & HTTP server cleanly...`);
    const forceExitTimer = setTimeout(() => {
      process.exit(0);
    }, 8000);
    forceExitTimer.unref();

    for (const cli of commWss.clients) {
      try {
        cli.terminate();
      } catch {
        // Ignore termination failure
      }
    }
    for (const cli of areaSyncWss.clients) {
      try {
        cli.terminate();
      } catch {
        // Ignore termination failure
      }
    }
    commWss.close();
    areaSyncWss.close();
    httpServer.close(() => {
      clearTimeout(forceExitTimer);
      process.exit(0);
    });
  };

  process.on('SIGTERM', () => gracefulShutdown('SIGTERM'));
  process.on('SIGINT', () => gracefulShutdown('SIGINT'));
}

void startServer();
