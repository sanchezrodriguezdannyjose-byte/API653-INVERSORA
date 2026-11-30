import crypto from 'crypto';
import fs from 'fs';
import http from 'http';
import os from 'os';
import path from 'path';
import zlib from 'zlib';
import express, { type Request, type Response } from 'express';
import { createServer as createViteServer } from 'vite';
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

function loadClaimedDeployAuth(): StoredDeployAuth | null {
  try {
    if (!fs.existsSync(DEPLOY_AUTH_FILE)) return null;
    const raw = fs.readFileSync(DEPLOY_AUTH_FILE, 'utf8');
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

function signDeploySessionToken(): string {
  const payload = Buffer.from(
    JSON.stringify({
      scope: 'github_deploy_export',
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

function verifyDeploySessionToken(token: string): boolean {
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
    if (decoded.scope !== 'github_deploy_export') return false;
    if (typeof decoded.exp !== 'number' || decoded.exp <= Date.now()) return false;
    return true;
  } catch {
    return false;
  }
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
    subtitle: 'Coordinación integral T-2303 · T-2208 · T-2209',
  },
  {
    id: 'cuadrilla-t2303',
    title: 'Cuadrilla Tanque T-2303',
    subtitle: 'Frente de obra, permisos SIAHO y soldadura T-2303',
  },
  {
    id: 'cuadrilla-t2208',
    title: 'Cuadrilla Tanque T-2208',
    subtitle: 'Frente de obra, inspección END y recubrimientos T-2208',
  },
  {
    id: 'cuadrilla-t2209',
    title: 'Cuadrilla Tanque T-2209',
    subtitle: 'Frente de obra, fondo anular y pruebas T-2209',
  },
  {
    id: 'siaho-qaqc',
    title: 'Supervisión SIAHO & QA/QC',
    subtitle: 'Permisos IR-S, atmósferas, LOTO, MTR 3.1 y liberación FME',
  },
];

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
          if (rec && typeof rec.id === 'string' && Array.isArray(rec.messages)) {
            map.set(id, {
              ...rec,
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

async function startServer(): Promise<void> {
  const app = express();
  const httpServer = http.createServer(app);
  const commWss = new WebSocketServer({ noServer: true });

  httpServer.on('upgrade', (req, socket, head) => {
    try {
      const url = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
      if (url.pathname === '/ws/comm-hub') {
        commWss.handleUpgrade(req, socket, head, (ws) => {
          commWss.emit('connection', ws, req);
        });
      }
    } catch {
      socket.destroy();
    }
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

  if (process.env.NODE_ENV !== 'production') {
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
}

void startServer();
