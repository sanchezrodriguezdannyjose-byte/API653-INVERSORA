import crypto from 'crypto';
import fs from 'fs';
import http from 'http';
import os from 'os';
import path from 'path';
import express, { type Request, type Response } from 'express';
import { createServer as createViteServer } from 'vite';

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

const memorySessions = new Map<string, StoredTransferSession>();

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

async function startServer(): Promise<void> {
  const app = express();
  const httpServer = http.createServer(app);

  app.use(express.json({ limit: '25mb' }));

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
