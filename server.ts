import { execFile } from 'child_process';
import crypto from 'crypto';
import fs from 'fs';
import http from 'http';
import os from 'os';
import path from 'path';
import { promisify } from 'util';
import zlib from 'zlib';
import express, { type Request, type Response } from 'express';
import nodemailer from 'nodemailer';
import { WebSocketServer, WebSocket } from 'ws';

const execFileAsync = promisify(execFile);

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
const PROCURA_AUTH_FILE = path.resolve(os.tmpdir(), 'sgm_api653_procura_auth.json');
const REPORTES_AUTH_FILE = path.resolve(os.tmpdir(), 'sgm_api653_reportes_auth.json');
const PUBLISH_OPTIMIZER_AUTH_FILE = path.resolve(
  os.tmpdir(),
  'sgm_api653_publish_optimizer_auth.json'
);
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

function getEnvProcuraPasscode(): string {
  return (process.env.PROCURA_ACCESS_PASSCODE || '').trim();
}

function getEnvReportesPasscode(): string {
  return (process.env.REPORTES_DIARIOS_ACCESS_PASSCODE || '').trim();
}

function getEnvPublishOptimizerPasscode(): string {
  return (process.env.PUBLISH_OPTIMIZER_PASSCODE || '').trim();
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

function loadClaimedProcuraAuth(): StoredDeployAuth | null {
  return loadClaimedAuthFile(PROCURA_AUTH_FILE);
}

function loadClaimedReportesAuth(): StoredDeployAuth | null {
  return loadClaimedAuthFile(REPORTES_AUTH_FILE);
}

function loadClaimedPublishOptimizerAuth(): StoredDeployAuth | null {
  return loadClaimedAuthFile(PUBLISH_OPTIMIZER_AUTH_FILE);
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

type ScopedAuthTokenKind =
  | 'github_deploy_export'
  | 'testigos_valuacion'
  | 'procura_logistica'
  | 'reportes_diarios'
  | 'publish_optimizer';

const revokedSessionJtis = new Map<string, number>();

function pruneRevokedSessionJtis(now: number): void {
  if (revokedSessionJtis.size < 200) return;
  for (const [jti, exp] of revokedSessionJtis.entries()) {
    if (exp <= now) {
      revokedSessionJtis.delete(jti);
    }
  }
}

function signScopedSessionToken(scope: ScopedAuthTokenKind): string {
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
  expectedScope: ScopedAuthTokenKind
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
      jti?: string;
    };
    if (decoded.scope !== expectedScope) return false;
    const now = Date.now();
    if (typeof decoded.exp !== 'number' || decoded.exp <= now) return false;
    if (typeof decoded.jti === 'string' && revokedSessionJtis.has(decoded.jti)) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

function revokeScopedSessionToken(token: string, expectedScope: ScopedAuthTokenKind): void {
  if (!verifyScopedSessionToken(token, expectedScope)) return;
  try {
    const payloadB64 = token.split('.')[0];
    const decoded = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8')) as {
      jti?: string;
      exp?: number;
    };
    if (typeof decoded.jti === 'string' && typeof decoded.exp === 'number') {
      pruneRevokedSessionJtis(Date.now());
      revokedSessionJtis.set(decoded.jti, decoded.exp);
    }
  } catch {
    // ignore malformed token revocation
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

function signProcuraSessionToken(): string {
  return signScopedSessionToken('procura_logistica');
}

function verifyProcuraSessionToken(token: string): boolean {
  return verifyScopedSessionToken(token, 'procura_logistica');
}

function signReportesSessionToken(): string {
  return signScopedSessionToken('reportes_diarios');
}

function verifyReportesSessionToken(token: string): boolean {
  return verifyScopedSessionToken(token, 'reportes_diarios');
}

function signPublishOptimizerSessionToken(): string {
  return signScopedSessionToken('publish_optimizer');
}

function verifyPublishOptimizerSessionToken(token: string): boolean {
  return verifyScopedSessionToken(token, 'publish_optimizer');
}

function revokePublishOptimizerSessionToken(token: string): void {
  revokeScopedSessionToken(token, 'publish_optimizer');
}

function extractBearerToken(req: Request): string {
  const authHeader = req.headers.authorization;
  if (typeof authHeader === 'string' && authHeader.startsWith('Bearer ')) {
    return authHeader.slice(7).trim();
  }
  return '';
}

const optimizerActionsByIp = new Map<string, { count: number; resetAtMs: number }>();

function checkOptimizerActionRateLimit(ip: string): boolean {
  const now = Date.now();
  const existing = optimizerActionsByIp.get(ip);
  if (!existing || existing.resetAtMs <= now) {
    optimizerActionsByIp.set(ip, { count: 1, resetAtMs: now + 5 * 60 * 1000 });
    return true;
  }
  if (existing.count >= 40) {
    return false;
  }
  existing.count += 1;
  return true;
}

interface PublishOptimizerFileEntry {
  relPath: string;
  name: string;
  sizeBytes: number;
  category: string;
  referenced: boolean;
  recommendedCleanup: boolean;
  modifiedAt: string;
}

interface ServerCacheEntry {
  id: 'vite_cache' | 'dev_dist' | 'dot_cache' | 'node_modules_cache';
  relPath: string;
  label: string;
  sizeBytes: number;
  exists: boolean;
}

interface PublishWorkspaceInspection {
  measuredAt: string;
  sizes: {
    srcBytes: number;
    publicBytes: number;
    publicUnusedBytes: number;
    distBytes: number;
    serverCachesBytes: number;
    aistudioBytes: number;
    nodeModulesBytes: number;
    prodDepsBytes: number;
    serverFileBytes: number;
    unoptimizedBuildBytes: number;
    optimizedImageEstimateBytes: number;
    cloudRunLimitBytes: number;
    targetBytes: number;
  };
  configs: {
    gitignoreHasAistudio: boolean;
    gitignoreHasDevDist: boolean;
    dockerfileExists: boolean;
    dockerfileOptimized: boolean;
    dockerignoreHasAistudio: boolean;
    dockerignoreHasDist: boolean;
  };
  publicFiles: PublishOptimizerFileEntry[];
  serverCaches: ServerCacheEntry[];
}

function getPathTotalBytesSafe(targetPath: string): number {
  try {
    if (!fs.existsSync(targetPath)) return 0;
    const stat = fs.lstatSync(targetPath);
    if (stat.isSymbolicLink()) return 0;
    if (stat.isFile()) return stat.size;
    if (!stat.isDirectory()) return 0;

    let total = 0;
    const entries = fs.readdirSync(targetPath, { withFileTypes: true });
    for (const entry of entries) {
      if (entry.isSymbolicLink()) continue;
      const fullPath = path.join(targetPath, entry.name);
      if (entry.isDirectory()) {
        total += getPathTotalBytesSafe(fullPath);
      } else if (entry.isFile()) {
        try {
          total += fs.lstatSync(fullPath).size;
        } catch {
          // ignore unreadable entry
        }
      }
    }
    return total;
  } catch {
    return 0;
  }
}

function measureProductionDependenciesBytes(rootDir: string): number {
  const pkgPath = path.join(rootDir, 'package.json');
  const nodeModulesDir = path.join(rootDir, 'node_modules');
  if (!fs.existsSync(pkgPath) || !fs.existsSync(nodeModulesDir)) return 0;

  try {
    const rootPkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8')) as {
      dependencies?: Record<string, string>;
    };
    const queue = Object.keys(rootPkg.dependencies || {});
    const visited = new Set<string>();
    let total = 0;

    while (queue.length > 0) {
      const pkgName = queue.shift();
      if (!pkgName || visited.has(pkgName)) continue;
      visited.add(pkgName);

      const pkgDir = path.resolve(nodeModulesDir, pkgName);
      if (!pkgDir.startsWith(nodeModulesDir + path.sep) || !fs.existsSync(pkgDir)) {
        continue;
      }

      // Measure package files excluding nested node_modules (traversed via BFS if needed)
      const measurePkgFiles = (dir: string) => {
        try {
          const entries = fs.readdirSync(dir, { withFileTypes: true });
          for (const entry of entries) {
            if (entry.isSymbolicLink()) continue;
            if (entry.name === 'node_modules') continue;
            const full = path.join(dir, entry.name);
            if (entry.isDirectory()) {
              measurePkgFiles(full);
            } else if (entry.isFile()) {
              total += fs.lstatSync(full).size;
            }
          }
        } catch {
          // ignore
        }
      };
      measurePkgFiles(pkgDir);

      try {
        const subPkgRaw = fs.readFileSync(path.join(pkgDir, 'package.json'), 'utf8');
        const subPkg = JSON.parse(subPkgRaw) as {
          dependencies?: Record<string, string>;
          optionalDependencies?: Record<string, string>;
        };
        for (const dep of Object.keys(subPkg.dependencies || {})) {
          if (!visited.has(dep)) queue.push(dep);
        }
        for (const optDep of Object.keys(subPkg.optionalDependencies || {})) {
          if (!visited.has(optDep) && fs.existsSync(path.join(nodeModulesDir, optDep))) {
            queue.push(optDep);
          }
        }
      } catch {
        // ignore missing sub-package.json
      }
    }

    return total;
  } catch {
    return 0;
  }
}

const REFERENCE_SCAN_EXTS = new Set(['.ts', '.tsx', '.js', '.jsx', '.html', '.css', '.json']);

function collectReferenceCorpus(rootDir: string): string {
  const chunks: string[] = [];
  const walkSrc = (dir: string) => {
    try {
      const entries = fs.readdirSync(dir, { withFileTypes: true });
      for (const entry of entries) {
        if (entry.isSymbolicLink()) continue;
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) {
          walkSrc(full);
        } else if (entry.isFile() && REFERENCE_SCAN_EXTS.has(path.extname(entry.name).toLowerCase())) {
          try {
            chunks.push(fs.readFileSync(full, 'utf8'));
          } catch {
            // ignore
          }
        }
      }
    } catch {
      // ignore
    }
  };

  walkSrc(path.join(rootDir, 'src'));
  for (const rootFile of ['index.html', 'vite.config.ts', 'server.ts']) {
    const p = path.join(rootDir, rootFile);
    if (fs.existsSync(p)) {
      try {
        chunks.push(fs.readFileSync(p, 'utf8'));
      } catch {
        // ignore
      }
    }
  }
  return chunks.join('\n');
}

const PROTECTED_PWA_REL_PATHS = new Set([
  '.nojekyll',
  'favicon.ico',
  'favicon.png',
  'apple-touch-icon.png',
  'icon.svg',
  'pwa-192x192.png',
  'pwa-512x512.png',
  'pwa-maskable-512x512.png',
]);

const SERVER_CACHE_TARGETS: ReadonlyArray<{
  id: ServerCacheEntry['id'];
  relPath: string;
  label: string;
}> = [
  { id: 'vite_cache', relPath: '.vite', label: 'Caché de compilación Vite (.vite/)' },
  { id: 'dev_dist', relPath: 'dev-dist', label: 'Caché Service Worker PWA desarrollo (dev-dist/)' },
  { id: 'dot_cache', relPath: '.cache', label: 'Caché temporal de herramientas (.cache/)' },
  {
    id: 'node_modules_cache',
    relPath: 'node_modules/.cache',
    label: 'Caché de paquetes npm/esbuild (node_modules/.cache/)',
  },
];

function inspectPublishWorkspace(rootDirInput: string): PublishWorkspaceInspection {
  const rootDir = path.resolve(rootDirInput);
  const publicDir = path.resolve(rootDir, 'public');
  const corpus = collectReferenceCorpus(rootDir);

  const publicFiles: PublishOptimizerFileEntry[] = [];
  const walkPublic = (dir: string) => {
    if (!fs.existsSync(dir)) return;
    const entries = fs.readdirSync(dir, { withFileTypes: true });
    for (const entry of entries) {
      if (entry.isSymbolicLink()) continue;
      const fullPath = path.resolve(dir, entry.name);
      if (!fullPath.startsWith(publicDir + path.sep)) continue;
      if (entry.isDirectory()) {
        walkPublic(fullPath);
      } else if (entry.isFile()) {
        try {
          const stat = fs.lstatSync(fullPath);
          const relPath = path.relative(publicDir, fullPath).split(path.sep).join('/');
          const name = path.basename(relPath);
          const ext = path.extname(name).toLowerCase();
          const isScreenshotOrChat =
            name.startsWith('Screenshot_') || name.startsWith('Chat_de_WhatsApp');
          const referenced =
            PROTECTED_PWA_REL_PATHS.has(relPath) ||
            corpus.includes(relPath) ||
            corpus.includes(name);

          let category = 'Archivo estático';
          if (isScreenshotOrChat) {
            category = 'Captura / Adjunto de chat';
          } else if (PROTECTED_PWA_REL_PATHS.has(relPath)) {
            category = 'Icono / PWA';
          } else if (ext === '.pdf') {
            category = 'Documento PDF';
          } else if (['.png', '.jpg', '.jpeg', '.webp', '.svg', '.gif'].includes(ext)) {
            category = 'Imagen de Proyecto';
          }

          publicFiles.push({
            relPath,
            name,
            sizeBytes: stat.size,
            category,
            referenced,
            recommendedCleanup: !referenced,
            modifiedAt: stat.mtime.toISOString(),
          });
        } catch {
          // ignore unreadable entry
        }
      }
    }
  };
  walkPublic(publicDir);

  publicFiles.sort((a, b) => {
    if (a.recommendedCleanup !== b.recommendedCleanup) {
      return a.recommendedCleanup ? -1 : 1;
    }
    return b.sizeBytes - a.sizeBytes;
  });

  const serverCaches: ServerCacheEntry[] = SERVER_CACHE_TARGETS.map((target) => {
    const absPath = path.resolve(rootDir, target.relPath);
    const exists = absPath.startsWith(rootDir + path.sep) && fs.existsSync(absPath);
    const sizeBytes = exists ? getPathTotalBytesSafe(absPath) : 0;
    return {
      id: target.id,
      relPath: target.relPath,
      label: target.label,
      sizeBytes,
      exists,
    };
  });

  const serverCachesBytes = serverCaches.reduce((acc, c) => acc + c.sizeBytes, 0);
  const srcBytes = getPathTotalBytesSafe(path.join(rootDir, 'src'));
  const publicBytes = getPathTotalBytesSafe(publicDir);
  const publicUnusedBytes = publicFiles
    .filter((f) => f.recommendedCleanup)
    .reduce((acc, f) => acc + f.sizeBytes, 0);
  const distBytes = getPathTotalBytesSafe(path.join(rootDir, 'dist'));
  const aistudioBytes = getPathTotalBytesSafe(path.join(rootDir, '.aistudio'));
  const nodeModulesBytes = getPathTotalBytesSafe(path.join(rootDir, 'node_modules'));
  const prodDepsBytes = measureProductionDependenciesBytes(rootDir);
  const serverFileBytes = getPathTotalBytesSafe(path.join(rootDir, 'server.ts'));

  const bundlePayloadBytes = distBytes > 0 ? distBytes : srcBytes + publicBytes;
  const unoptimizedBuildBytes = bundlePayloadBytes + nodeModulesBytes + aistudioBytes;
  const optimizedImageEstimateBytes = bundlePayloadBytes + prodDepsBytes + serverFileBytes;

  const gitignorePath = path.join(rootDir, '.gitignore');
  const gitignoreLines = fs.existsSync(gitignorePath)
    ? fs
        .readFileSync(gitignorePath, 'utf8')
        .split(/\r?\n/)
        .map((l) => l.trim())
    : [];
  const gitignoreHasAistudio = gitignoreLines.some(
    (l) => l === '.aistudio' || l === '.aistudio/'
  );
  const gitignoreHasDevDist = gitignoreLines.some(
    (l) => l === 'dev-dist' || l === 'dev-dist/'
  );

  const dockerfilePath = path.join(rootDir, 'Dockerfile');
  const dockerfileExists = fs.existsSync(dockerfilePath);
  const dockerfileContent = dockerfileExists ? fs.readFileSync(dockerfilePath, 'utf8') : '';
  const dockerfileOptimized =
    dockerfileExists &&
    (dockerfileContent.includes('--omit=dev') || dockerfileContent.includes('server.cjs')) &&
    dockerfileContent.includes('AS builder');

  const dockerignorePath = path.join(rootDir, '.dockerignore');
  const dockerignoreLines = fs.existsSync(dockerignorePath)
    ? fs
        .readFileSync(dockerignorePath, 'utf8')
        .split(/\r?\n/)
        .map((l) => l.trim())
    : [];
  const dockerignoreHasAistudio = dockerignoreLines.some(
    (l) => l === '.aistudio' || l === '.aistudio/'
  );
  const dockerignoreHasDist = dockerignoreLines.some(
    (l) => l === 'dist' || l === 'dist/'
  );

  return {
    measuredAt: new Date().toISOString(),
    sizes: {
      srcBytes,
      publicBytes,
      publicUnusedBytes,
      distBytes,
      serverCachesBytes,
      aistudioBytes,
      nodeModulesBytes,
      prodDepsBytes,
      serverFileBytes,
      unoptimizedBuildBytes,
      optimizedImageEstimateBytes,
      cloudRunLimitBytes: 250 * 1024 * 1024,
      targetBytes: 65 * 1024 * 1024,
    },
    configs: {
      gitignoreHasAistudio,
      gitignoreHasDevDist,
      dockerfileExists,
      dockerfileOptimized,
      dockerignoreHasAistudio,
      dockerignoreHasDist,
    },
    publicFiles,
    serverCaches,
  };
}

const OPTIMIZED_MULTISTAGE_DOCKERFILE = `# Etapa 1: Compilación frontend Vite + bundle único del servidor (devDependencies solo en etapa temporal)
FROM node:22-slim AS builder
WORKDIR /app
COPY package.json package-lock.json* ./
RUN if [ -f package-lock.json ]; then npm ci --include=dev --no-audit --no-fund; else npm install --include=dev --no-audit --no-fund; fi
COPY . .
RUN npm run build && ./node_modules/.bin/esbuild server.ts --bundle --platform=node --format=cjs --outfile=server.cjs --external:vite --minify

# Etapa 2: Runtime mínimo de producción en Alpine sin node_modules (imagen total ~160 MB)
FROM node:22-alpine AS runner
WORKDIR /app
ENV NODE_ENV=production
ENV PORT=3000
COPY --from=builder /app/dist ./dist
COPY --from=builder /app/server.cjs ./server.cjs
COPY --from=builder /app/package.json ./package.json
EXPOSE 3000
CMD ["node", "server.cjs"]
`;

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

interface CommMessageReply {
  id: string;
  senderName: string;
  textSnippet: string;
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
  replyTo?: CommMessageReply;
  mentions?: string[];
  reactions?: Record<string, string[]>;
  kind: 'text' | 'system' | 'call_invite';
  createdAtIso: string;
}

interface CommRoomRecord {
  id: string;
  title: string;
  subtitle: string;
  jitsiRoomName: string;
  isDirect?: boolean;
  messages: CommMessageRecord[];
  createdAtIso: string;
}

interface ConnectedCommClient {
  clientId: string;
  roomId: string;
  userName: string;
  role: string;
  statusText: string;
  deviceType: 'Móvil' | 'Escritorio';
  inVideoCall: boolean;
  micMuted: boolean;
  camOff: boolean;
  joinedAtIso: string;
  ws: WebSocket;
}

interface HttpCommParticipant {
  clientId: string;
  roomId: string;
  userName: string;
  role: string;
  statusText: string;
  deviceType: 'Móvil' | 'Escritorio';
  inVideoCall: boolean;
  micMuted: boolean;
  camOff: boolean;
  joinedAtIso: string;
  lastSeenMs: number;
}

const COMM_ROOMS_FILE = path.resolve(os.tmpdir(), 'sgm_api653_comm_rooms.json');
const MAX_COMM_MESSAGES_PER_ROOM = 250;
const HTTP_PARTICIPANT_TTL_MS = 30000;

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
const ALLOWED_REACTION_CODES = new Set(['👍', '✅', '⚠️', '👀', '👏']);

function sanitizeRoomId(raw: string): string {
  const cleaned = String(raw || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9-_]/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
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
          text: `Canal activo (${def.title}). Todos los participantes pueden ingresar, escribir en tiempo real, mencionar compañeros o iniciar videollamada grupal.`,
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
const httpCommParticipants = new Map<string, HttpCommParticipant>();

function pruneExpiredHttpParticipants(): void {
  const now = Date.now();
  httpCommParticipants.forEach((entry, key) => {
    if (now - entry.lastSeenMs > HTTP_PARTICIPANT_TTL_MS) {
      httpCommParticipants.delete(key);
    }
  });
}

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

function getOrCreateCommRoom(
  roomIdRaw: string,
  customTitle?: string,
  customSubtitle?: string,
  isDirect?: boolean
): CommRoomRecord {
  const roomId = sanitizeRoomId(roomIdRaw);
  const existing = commRooms.get(roomId);
  if (existing) return existing;

  const nowIso = new Date().toISOString();
  const title = (customTitle || `Sala ${roomId}`).trim().slice(0, 72);
  const subtitle = (
    customSubtitle ||
    (isDirect
      ? 'Conversación directa entre participantes'
      : 'Canal operativo de coordinación de cuadrilla')
  )
    .trim()
    .slice(0, 120);
  const created: CommRoomRecord = {
    id: roomId,
    title,
    subtitle,
    jitsiRoomName: buildJitsiRoomSlug(roomId),
    isDirect: Boolean(isDirect) || roomId.startsWith('dm-'),
    messages: [
      {
        id: `sys-init-${roomId}-${Date.now()}`,
        roomId,
        senderId: 'system',
        senderName: 'Centro de Comunicaciones SGM',
        senderRole: 'Sistema',
        text: isDirect
          ? `Chat directo "${title}" listo para conversar en línea.`
          : `Canal "${title}" creado y disponible para chat en línea y videollamadas.`,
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

interface CommParticipantPublic {
  clientId: string;
  roomId: string;
  roomTitle: string;
  userName: string;
  role: string;
  statusText: string;
  deviceType: 'Móvil' | 'Escritorio';
  inVideoCall: boolean;
  micMuted: boolean;
  camOff: boolean;
  joinedAtIso: string;
}

function getAllCommParticipants(): CommParticipantPublic[] {
  pruneExpiredHttpParticipants();
  const byClientId = new Map<string, CommParticipantPublic>();

  httpCommParticipants.forEach((p) => {
    const roomTitle = commRooms.get(p.roomId)?.title || p.roomId;
    byClientId.set(p.clientId, {
      clientId: p.clientId,
      roomId: p.roomId,
      roomTitle,
      userName: p.userName,
      role: p.role,
      statusText: p.statusText,
      deviceType: p.deviceType,
      inVideoCall: p.inVideoCall,
      micMuted: p.micMuted,
      camOff: p.camOff,
      joinedAtIso: p.joinedAtIso,
    });
  });

  commClients.forEach((client) => {
    if (client.ws.readyState === WebSocket.OPEN) {
      const roomTitle = commRooms.get(client.roomId)?.title || client.roomId;
      byClientId.set(client.clientId, {
        clientId: client.clientId,
        roomId: client.roomId,
        roomTitle,
        userName: client.userName,
        role: client.role,
        statusText: client.statusText,
        deviceType: client.deviceType,
        inVideoCall: client.inVideoCall,
        micMuted: client.micMuted,
        camOff: client.camOff,
        joinedAtIso: client.joinedAtIso,
      });
    }
  });

  return Array.from(byClientId.values()).sort((a, b) =>
    a.userName.localeCompare(b.userName, 'es')
  );
}

function getRoomParticipants(roomId: string): CommParticipantPublic[] {
  return getAllCommParticipants().filter((p) => p.roomId === roomId);
}

function getRoomsSummaryPayload() {
  const allParticipants = getAllCommParticipants();
  const countByRoom = new Map<string, number>();
  allParticipants.forEach((p) => {
    countByRoom.set(p.roomId, (countByRoom.get(p.roomId) || 0) + 1);
  });

  return Array.from(commRooms.values()).map((r) => ({
    id: r.id,
    title: r.title,
    subtitle: r.subtitle,
    jitsiRoomName: r.jitsiRoomName,
    isDirect: Boolean(r.isDirect),
    onlineCount: countByRoom.get(r.id) || 0,
    messageCount: r.messages.length,
  }));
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

function broadcastGlobalCommUpdate(): void {
  const payload = JSON.stringify({
    type: 'rooms:update',
    rooms: getRoomsSummaryPayload(),
    globalParticipants: getAllCommParticipants(),
  });
  commClients.forEach((client) => {
    if (client.ws.readyState === WebSocket.OPEN) {
      client.ws.send(payload);
    }
  });
}

function sanitizeReplyTo(raw: unknown): CommMessageReply | undefined {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined;
  const obj = raw as Record<string, unknown>;
  const id = typeof obj.id === 'string' ? obj.id.trim().slice(0, 64) : '';
  const senderName = typeof obj.senderName === 'string' ? obj.senderName.trim().slice(0, 64) : '';
  const textSnippet = typeof obj.textSnippet === 'string' ? obj.textSnippet.trim().slice(0, 140) : '';
  if (!id || !senderName || !textSnippet) return undefined;
  return { id, senderName, textSnippet };
}

function sanitizeMentions(raw: unknown): string[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const cleaned = raw
    .filter((v): v is string => typeof v === 'string' && v.trim().length > 0)
    .map((v) => v.trim().slice(0, 64))
    .slice(0, 10);
  return cleaned.length > 0 ? Array.from(new Set(cleaned)) : undefined;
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

function toggleMessageReaction(
  room: CommRoomRecord,
  msgId: string,
  emoji: string,
  userName: string
): CommMessageRecord | null {
  if (!ALLOWED_REACTION_CODES.has(emoji)) return null;
  const cleanUser = userName.trim().slice(0, 64);
  if (!cleanUser) return null;
  const msg = room.messages.find((m) => m.id === msgId);
  if (!msg) return null;

  const current = { ...(msg.reactions || {}) };
  const users = Array.isArray(current[emoji]) ? [...current[emoji]] : [];
  const idx = users.indexOf(cleanUser);
  if (idx >= 0) {
    users.splice(idx, 1);
  } else {
    users.push(cleanUser);
  }
  if (users.length === 0) {
    delete current[emoji];
  } else {
    current[emoji] = users;
  }
  msg.reactions = Object.keys(current).length > 0 ? current : undefined;
  persistCommRooms();
  return msg;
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
    fullName: 'Ing. Yrania Blanco',
    roleTitle: 'Planificador Principal · Cronograma, EDT y Seguimiento OT',
    primaryArea: 'planificacion',
    allowedAreas: ['planificacion'],
    isAdmin: false,
    active: true,
    linkedProfileId: 'USR-PLAN',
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
            const isLegacyPlannerSeed =
              candidate.id === 'USR-PLAN' &&
              candidate.fullName === 'Coordinador de Planificación EDT';
            map.set(candidate.id, {
              ...candidate,
              fullName: isLegacyPlannerSeed ? 'Ing. Yrania Blanco' : candidate.fullName,
              roleTitle: isLegacyPlannerSeed
                ? 'Planificador Principal · Cronograma, EDT y Seguimiento OT'
                : candidate.roleTitle,
              linkedProfileId:
                isLegacyPlannerSeed ? 'USR-PLAN' : candidate.linkedProfileId,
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
  app.set('trust proxy', 1);
  const httpServer = http.createServer(app);
  const commWss = new WebSocketServer({ noServer: true });
  const areaSyncWss = new WebSocketServer({ noServer: true });

  httpServer.on('upgrade', (req, socket, head) => {
    socket.on('error', () => {
      // Prevent unhandled socket errors during upgrade teardown
    });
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
          const customSubtitle =
            typeof data.roomSubtitle === 'string' ? data.roomSubtitle : undefined;
          const isDirect = Boolean(data.isDirect) || roomId.startsWith('dm-');
          const room = getOrCreateCommRoom(roomId, customTitle, customSubtitle, isDirect);
          const clientId =
            typeof data.clientId === 'string' && data.clientId.trim()
              ? data.clientId.trim().slice(0, 64)
              : `cli-${crypto.randomBytes(6).toString('hex')}`;
          const userName =
            typeof data.userName === 'string' && data.userName.trim()
              ? data.userName.trim().slice(0, 64)
              : 'Participante Invitado';
          const role =
            typeof data.role === 'string' && data.role.trim()
              ? data.role.trim().slice(0, 48)
              : 'Cuadrilla';
          const statusText =
            typeof data.statusText === 'string' && data.statusText.trim()
              ? data.statusText.trim().slice(0, 40)
              : 'Disponible';
          const deviceType = data.deviceType === 'Móvil' ? 'Móvil' : 'Escritorio';
          const inVideoCall = Boolean(data.inVideoCall);
          const micMuted = Boolean(data.micMuted);
          const camOff = Boolean(data.camOff);

          // Remove from previous room / HTTP fallback registry if switching
          const prev = activeClientId ? commClients.get(activeClientId) : undefined;
          const prevRoomId = prev?.roomId;
          httpCommParticipants.delete(clientId);

          activeClientId = clientId;
          commClients.set(clientId, {
            clientId,
            roomId: room.id,
            userName,
            role,
            statusText,
            deviceType,
            inVideoCall,
            micMuted,
            camOff,
            joinedAtIso: prev?.joinedAtIso || new Date().toISOString(),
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
                isDirect: Boolean(room.isDirect),
                messages: room.messages,
              },
              participants: getRoomParticipants(room.id),
              globalParticipants: getAllCommParticipants(),
              rooms: getRoomsSummaryPayload(),
            })
          );

          broadcastToCommRoom(room.id, {
            type: 'presence:update',
            roomId: room.id,
            participants: getRoomParticipants(room.id),
          });
          broadcastGlobalCommUpdate();
          return;
        }

        const client = activeClientId ? commClients.get(activeClientId) : undefined;
        if (!client) return;

        if (type === 'profile:update') {
          const nextName =
            typeof data.userName === 'string' && data.userName.trim()
              ? data.userName.trim().slice(0, 64)
              : client.userName;
          const nextRole =
            typeof data.role === 'string' && data.role.trim()
              ? data.role.trim().slice(0, 48)
              : client.role;
          const nextStatus =
            typeof data.statusText === 'string' && data.statusText.trim()
              ? data.statusText.trim().slice(0, 40)
              : client.statusText;

          client.userName = nextName;
          client.role = nextRole;
          client.statusText = nextStatus;

          broadcastToCommRoom(client.roomId, {
            type: 'presence:update',
            roomId: client.roomId,
            participants: getRoomParticipants(client.roomId),
          });
          broadcastGlobalCommUpdate();
          return;
        }

        if (type === 'typing:status') {
          broadcastToCommRoom(
            client.roomId,
            {
              type: 'typing:update',
              roomId: client.roomId,
              clientId: client.clientId,
              userName: client.userName,
              isTyping: Boolean(data.isTyping),
            },
            client.clientId
          );
          return;
        }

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
          const replyTo = sanitizeReplyTo(data.replyTo);
          const mentions = sanitizeMentions(data.mentions);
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
            replyTo,
            mentions,
            kind,
          });

          if (!duplicate) {
            broadcastToCommRoom(room.id, {
              type: 'chat:message',
              roomId: room.id,
              message,
            });
            // Notify clients in other rooms about activity / mentions / DMs
            const activityPayload = JSON.stringify({
              type: 'room:activity',
              roomId: room.id,
              roomTitle: room.title,
              isDirect: Boolean(room.isDirect),
              senderId: client.clientId,
              senderName: client.userName,
              textSnippet: text.slice(0, 100),
              mentions: mentions || [],
            });
            commClients.forEach((other) => {
              if (other.roomId !== room.id && other.ws.readyState === WebSocket.OPEN) {
                other.ws.send(activityPayload);
              }
            });
            broadcastGlobalCommUpdate();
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

        if (type === 'chat:react') {
          const msgId = typeof data.msgId === 'string' ? data.msgId.trim().slice(0, 80) : '';
          const emoji = typeof data.emoji === 'string' ? data.emoji.trim().slice(0, 8) : '';
          if (!msgId || !emoji) return;
          const room = getOrCreateCommRoom(client.roomId);
          const updated = toggleMessageReaction(room, msgId, emoji, client.userName);
          if (updated) {
            broadcastToCommRoom(room.id, {
              type: 'chat:reaction',
              roomId: room.id,
              msgId: updated.id,
              reactions: updated.reactions || {},
            });
          }
          return;
        }

        if (type === 'call:status') {
          client.inVideoCall = Boolean(data.inVideoCall);
          if (typeof data.micMuted === 'boolean') client.micMuted = data.micMuted;
          if (typeof data.camOff === 'boolean') client.camOff = data.camOff;
          broadcastToCommRoom(client.roomId, {
            type: 'presence:update',
            roomId: client.roomId,
            participants: getRoomParticipants(client.roomId),
          });
          broadcastGlobalCommUpdate();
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
        broadcastGlobalCommUpdate();
      }
    });
  });

  app.use(express.json({ limit: '25mb' }));

  // Communications Center HTTP endpoints (initial list + HTTP fallback when WS unavailable)
  app.get('/api/comm/rooms', (_req: Request, res: Response) => {
    res.status(200).json({
      ok: true,
      rooms: getRoomsSummaryPayload(),
      globalParticipants: getAllCommParticipants(),
    });
  });

  app.post('/api/comm/rooms', (req: Request, res: Response) => {
    const rawTitle = typeof req.body?.title === 'string' ? req.body.title.trim() : '';
    const rawId = typeof req.body?.roomId === 'string' ? req.body.roomId.trim() : rawTitle;
    const rawSubtitle = typeof req.body?.subtitle === 'string' ? req.body.subtitle.trim() : '';
    const isDirect = Boolean(req.body?.isDirect);
    if (!rawId) {
      res.status(400).json({ ok: false, error: 'Nombre de sala requerido.' });
      return;
    }
    const room = getOrCreateCommRoom(rawId, rawTitle || undefined, rawSubtitle || undefined, isDirect);
    broadcastGlobalCommUpdate();
    res.status(201).json({
      ok: true,
      room: {
        id: room.id,
        title: room.title,
        subtitle: room.subtitle,
        jitsiRoomName: room.jitsiRoomName,
        isDirect: Boolean(room.isDirect),
        onlineCount: getRoomParticipants(room.id).length,
        messageCount: room.messages.length,
      },
    });
  });

  app.post('/api/comm/rooms/dm', (req: Request, res: Response) => {
    const aName = typeof req.body?.fromName === 'string' ? req.body.fromName.trim().slice(0, 64) : '';
    const bName = typeof req.body?.toName === 'string' ? req.body.toName.trim().slice(0, 64) : '';
    const aKey = sanitizeRoomId(typeof req.body?.fromId === 'string' && req.body.fromId.trim() ? req.body.fromId : aName);
    const bKey = sanitizeRoomId(typeof req.body?.toId === 'string' && req.body.toId.trim() ? req.body.toId : bName);
    if (!aName || !bName) {
      res.status(400).json({ ok: false, error: 'Se requieren ambos participantes.' });
      return;
    }
    const pair = [aKey, bKey].sort();
    const digest = crypto
      .createHash('sha1')
      .update(pair.join('::'))
      .digest('hex')
      .slice(0, 12);
    const roomId = `dm-${digest}`;
    const title = `Directo: ${aName} ↔ ${bName}`;
    const room = getOrCreateCommRoom(
      roomId,
      title,
      `Conversación privada entre ${aName} y ${bName}`,
      true
    );
    broadcastGlobalCommUpdate();
    res.status(200).json({
      ok: true,
      room: {
        id: room.id,
        title: room.title,
        subtitle: room.subtitle,
        jitsiRoomName: room.jitsiRoomName,
        isDirect: true,
        messages: room.messages,
      },
    });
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
        isDirect: Boolean(room.isDirect),
        messages: room.messages,
      },
      participants: getRoomParticipants(room.id),
      globalParticipants: getAllCommParticipants(),
    });
  });

  app.post('/api/comm/rooms/:roomId/heartbeat', (req: Request, res: Response) => {
    const room = getOrCreateCommRoom(String(req.params.roomId || 'general-campana'));
    const clientId =
      typeof req.body?.clientId === 'string' && req.body.clientId.trim()
        ? req.body.clientId.trim().slice(0, 64)
        : '';
    if (!clientId) {
      res.status(400).json({ ok: false, error: 'clientId requerido.' });
      return;
    }

    // Only register in HTTP fallback map if not currently held by an open WebSocket
    const wsClient = commClients.get(clientId);
    if (!wsClient || wsClient.ws.readyState !== WebSocket.OPEN) {
      const prev = httpCommParticipants.get(clientId);
      const userName =
        typeof req.body?.userName === 'string' && req.body.userName.trim()
          ? req.body.userName.trim().slice(0, 64)
          : prev?.userName || 'Participante Invitado';
      const role =
        typeof req.body?.role === 'string' && req.body.role.trim()
          ? req.body.role.trim().slice(0, 48)
          : prev?.role || 'Cuadrilla';
      const statusText =
        typeof req.body?.statusText === 'string' && req.body.statusText.trim()
          ? req.body.statusText.trim().slice(0, 40)
          : prev?.statusText || 'Disponible';
      const deviceType = req.body?.deviceType === 'Móvil' ? 'Móvil' : 'Escritorio';
      const inVideoCall = Boolean(req.body?.inVideoCall);
      const micMuted = Boolean(req.body?.micMuted);
      const camOff = Boolean(req.body?.camOff);

      httpCommParticipants.set(clientId, {
        clientId,
        roomId: room.id,
        userName,
        role,
        statusText,
        deviceType,
        inVideoCall,
        micMuted,
        camOff,
        joinedAtIso: prev?.joinedAtIso || new Date().toISOString(),
        lastSeenMs: Date.now(),
      });
    }

    res.status(200).json({
      ok: true,
      room: {
        id: room.id,
        title: room.title,
        subtitle: room.subtitle,
        jitsiRoomName: room.jitsiRoomName,
        isDirect: Boolean(room.isDirect),
        messages: room.messages,
      },
      participants: getRoomParticipants(room.id),
      globalParticipants: getAllCommParticipants(),
      rooms: getRoomsSummaryPayload(),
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
        : 'Participante Invitado';
    const senderRole =
      typeof req.body?.senderRole === 'string' && req.body.senderRole.trim()
        ? req.body.senderRole.trim().slice(0, 48)
        : 'Cuadrilla';
    const senderId =
      typeof req.body?.senderId === 'string' && req.body.senderId.trim()
        ? req.body.senderId.trim().slice(0, 64)
        : `http-${crypto.randomBytes(4).toString('hex')}`;
    const replyTo = sanitizeReplyTo(req.body?.replyTo);
    const mentions = sanitizeMentions(req.body?.mentions);

    const { message, duplicate } = appendRoomMessage(room, {
      clientMsgId: typeof req.body?.clientMsgId === 'string' ? req.body.clientMsgId : undefined,
      roomId: room.id,
      senderId,
      senderName,
      senderRole,
      text,
      otRef: typeof req.body?.otRef === 'string' ? req.body.otRef.slice(0, 32) : undefined,
      tankRef: typeof req.body?.tankRef === 'string' ? req.body.tankRef.slice(0, 16) : undefined,
      replyTo,
      mentions,
      kind: req.body?.kind === 'call_invite' ? 'call_invite' : 'text',
    });

    if (!duplicate) {
      broadcastToCommRoom(room.id, {
        type: 'chat:message',
        roomId: room.id,
        message,
      });
      broadcastGlobalCommUpdate();
    }

    res.status(201).json({ ok: true, message });
  });

  app.post('/api/comm/rooms/:roomId/messages/:msgId/react', (req: Request, res: Response) => {
    const room = getOrCreateCommRoom(String(req.params.roomId || 'general-campana'));
    const msgId = String(req.params.msgId || '').trim().slice(0, 80);
    const emoji = typeof req.body?.emoji === 'string' ? req.body.emoji.trim().slice(0, 8) : '';
    const userName =
      typeof req.body?.userName === 'string' && req.body.userName.trim()
        ? req.body.userName.trim().slice(0, 64)
        : '';
    if (!msgId || !emoji || !userName) {
      res.status(400).json({ ok: false, error: 'Datos de reacción inválidos.' });
      return;
    }
    const updated = toggleMessageReaction(room, msgId, emoji, userName);
    if (!updated) {
      res.status(404).json({ ok: false, error: 'Mensaje o reacción no válida.' });
      return;
    }
    broadcastToCommRoom(room.id, {
      type: 'chat:reaction',
      roomId: room.id,
      msgId: updated.id,
      reactions: updated.reactions || {},
    });
    res.status(200).json({ ok: true, msgId: updated.id, reactions: updated.reactions || {} });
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

  // Server-backed Instant QR Digital Signature Invites (works even when Firebase Auth is unavailable)
  const SIGN_INVITES_DIR = path.resolve(os.tmpdir(), 'sgm_api653_qr_sign_invites');
  const SIGN_INVITE_TOKEN_REGEX = /^[a-f0-9]{32,64}$/;
  const SIGN_INVITE_DATA_URL_REGEX = /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/;
  const MAX_SIGN_INVITES = 200;
  const MAX_SIGN_DATA_URL_LEN = 250_000;

  interface StoredSignInvite {
    workspaceId: 'pd_guatire';
    token: string;
    docKey: string;
    docTitle: string;
    slotKey: string;
    slotKind: 'attendee' | 'approval' | 'conformity';
    slotLabel: string;
    signerName: string;
    signerRole: string;
    signerOrg: string;
    status: 'pending' | 'signed' | 'revoked';
    dataUrl: string;
    width: number;
    height: number;
    inkColor: string;
    signedAtIso: string;
    expiresAtMs: number;
    createdByUid: string;
    createdByName: string;
    createdAtIso: string;
    updatedAtIso: string;
  }

  const signInvitesMem = new Map<string, StoredSignInvite>();

  const sanitizeInviteKey = (raw: unknown, maxLen = 80): string => {
    const cleaned = String(raw ?? '')
      .trim()
      .replace(/[^a-zA-Z0-9_\-]+/g, '_')
      .replace(/_+/g, '_')
      .replace(/^_+|_+$/g, '');
    return (cleaned || 'slot').slice(0, maxLen);
  };

  const clampInviteStr = (raw: unknown, maxLen: number): string =>
    String(raw ?? '').trim().slice(0, maxLen);

  const ensureSignInvitesDir = (): void => {
    if (!fs.existsSync(SIGN_INVITES_DIR)) {
      fs.mkdirSync(SIGN_INVITES_DIR, { recursive: true, mode: 0o700 });
    }
  };

  const getSignInviteFilePath = (token: string): string | null => {
    if (!SIGN_INVITE_TOKEN_REGEX.test(token)) return null;
    const target = path.resolve(SIGN_INVITES_DIR, `${token}.json`);
    if (!target.startsWith(SIGN_INVITES_DIR + path.sep)) return null;
    return target;
  };

  const saveSignInvite = (invite: StoredSignInvite): void => {
    signInvitesMem.set(invite.token, invite);
    if (signInvitesMem.size > MAX_SIGN_INVITES) {
      const now = Date.now();
      for (const [k, v] of signInvitesMem) {
        if (v.expiresAtMs <= now) {
          signInvitesMem.delete(k);
        }
      }
      if (signInvitesMem.size > MAX_SIGN_INVITES) {
        const oldestKey = signInvitesMem.keys().next().value;
        if (oldestKey) signInvitesMem.delete(oldestKey);
      }
    }
    try {
      ensureSignInvitesDir();
      const fp = getSignInviteFilePath(invite.token);
      if (fp) {
        fs.writeFileSync(fp, JSON.stringify(invite), { mode: 0o600 });
      }
    } catch {
      // Memory store still serves this container if disk write fails
    }
  };

  const loadSignInvite = (token: string): StoredSignInvite | null => {
    if (!SIGN_INVITE_TOKEN_REGEX.test(token)) return null;
    const now = Date.now();
    let rec = signInvitesMem.get(token) || null;
    if (!rec) {
      const fp = getSignInviteFilePath(token);
      if (fp && fs.existsSync(fp)) {
        try {
          rec = JSON.parse(fs.readFileSync(fp, 'utf8')) as StoredSignInvite;
          signInvitesMem.set(token, rec);
        } catch {
          rec = null;
        }
      }
    }
    if (!rec) return null;
    if (rec.expiresAtMs <= now) {
      signInvitesMem.delete(token);
      return null;
    }
    return rec;
  };

  app.post('/api/signature-invites', (req: Request, res: Response) => {
    const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
    const rawKind = String(body.slotKind || 'approval');
    const slotKind: 'attendee' | 'approval' | 'conformity' =
      rawKind === 'attendee' || rawKind === 'conformity' ? rawKind : 'approval';
    const ttlDays = Math.max(1, Math.min(29, Math.round(Number(body.ttlDays) || 14)));
    const token = crypto.randomBytes(20).toString('hex');
    const nowIso = new Date().toISOString();

    const invite: StoredSignInvite = {
      workspaceId: 'pd_guatire',
      token,
      docKey: sanitizeInviteKey(body.docKey, 80),
      docTitle: clampInviteStr(body.docTitle, 180) || 'Documento SGM API 653',
      slotKey: sanitizeInviteKey(body.slotKey || 'firma_qr', 80),
      slotKind,
      slotLabel: clampInviteStr(body.slotLabel, 120) || 'Firma digital QR',
      signerName: clampInviteStr(body.signerName, 120),
      signerRole: clampInviteStr(body.signerRole, 120),
      signerOrg: clampInviteStr(body.signerOrg, 160),
      status: 'pending',
      dataUrl: '',
      width: 0,
      height: 0,
      inkColor: '#1E3A8A',
      signedAtIso: '',
      expiresAtMs: Date.now() + ttlDays * 24 * 60 * 60 * 1000,
      createdByUid: clampInviteStr(body.createdByUid, 80) || 'local_operator',
      createdByName: clampInviteStr(body.createdByName, 120) || 'Operador SGM',
      createdAtIso: nowIso,
      updatedAtIso: nowIso,
    };

    saveSignInvite(invite);
    res.status(201).json({ ok: true, invite });
  });

  app.get('/api/signature-invites/doc/:docKey', (req: Request, res: Response) => {
    const safeDocKey = sanitizeInviteKey(req.params.docKey, 80);
    const now = Date.now();
    const collected = new Map<string, StoredSignInvite>();

    for (const inv of signInvitesMem.values()) {
      if (inv.docKey === safeDocKey && inv.status === 'signed' && inv.expiresAtMs > now && inv.dataUrl) {
        collected.set(inv.token, inv);
      }
    }
    try {
      ensureSignInvitesDir();
      const files = fs.readdirSync(SIGN_INVITES_DIR);
      for (const file of files) {
        if (!file.endsWith('.json')) continue;
        const token = file.slice(0, -5);
        if (collected.has(token)) continue;
        const rec = loadSignInvite(token);
        if (rec && rec.docKey === safeDocKey && rec.status === 'signed' && rec.dataUrl) {
          collected.set(rec.token, rec);
        }
      }
    } catch {
      // Ignore directory read failure; memory results still returned
    }

    res.status(200).json({ ok: true, invites: Array.from(collected.values()) });
  });

  app.get('/api/signature-invites/:token', (req: Request, res: Response) => {
    const token = String(req.params.token || '').trim().toLowerCase();
    if (!SIGN_INVITE_TOKEN_REGEX.test(token)) {
      res.status(400).json({ ok: false, error: 'Token QR inválido.' });
      return;
    }
    const invite = loadSignInvite(token);
    if (!invite) {
      res.status(404).json({ ok: false, error: 'Código QR no encontrado o expirado.' });
      return;
    }
    res.status(200).json({ ok: true, invite });
  });

  app.post('/api/signature-invites/:token/submit', (req: Request, res: Response) => {
    const token = String(req.params.token || '').trim().toLowerCase();
    if (!SIGN_INVITE_TOKEN_REGEX.test(token)) {
      res.status(400).json({ ok: false, error: 'Token QR inválido.' });
      return;
    }
    const invite = loadSignInvite(token);
    if (!invite) {
      res.status(404).json({ ok: false, error: 'Código QR no encontrado o expirado.' });
      return;
    }
    if (invite.status !== 'pending') {
      res.status(409).json({ ok: false, error: 'Este código QR ya fue utilizado o anulado.' });
      return;
    }

    const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
    const dataUrl = String(body.dataUrl || '');
    if (dataUrl.length > MAX_SIGN_DATA_URL_LEN || !SIGN_INVITE_DATA_URL_REGEX.test(dataUrl)) {
      res.status(400).json({ ok: false, error: 'Imagen de firma inválida o demasiado grande.' });
      return;
    }

    const nowIso = new Date().toISOString();
    const updated: StoredSignInvite = {
      ...invite,
      status: 'signed',
      dataUrl,
      width: Math.max(1, Math.min(2000, Math.round(Number(body.width) || 320))),
      height: Math.max(1, Math.min(2000, Math.round(Number(body.height) || 120))),
      inkColor: clampInviteStr(body.inkColor || '#1E3A8A', 24) || '#1E3A8A',
      signedAtIso: clampInviteStr(body.signedAtIso || nowIso, 40) || nowIso,
      signerName:
        typeof body.signerName === 'string' && body.signerName.trim()
          ? clampInviteStr(body.signerName, 120)
          : invite.signerName,
      updatedAtIso: nowIso,
    };

    saveSignInvite(updated);
    res.status(200).json({ ok: true, invite: updated });
  });

  app.post('/api/signature-invites/:token/revoke', (req: Request, res: Response) => {
    const token = String(req.params.token || '').trim().toLowerCase();
    if (!SIGN_INVITE_TOKEN_REGEX.test(token)) {
      res.status(400).json({ ok: false, error: 'Token QR inválido.' });
      return;
    }
    const invite = loadSignInvite(token);
    if (!invite) {
      res.status(404).json({ ok: false, error: 'Código QR no encontrado o expirado.' });
      return;
    }
    const updated: StoredSignInvite = {
      ...invite,
      status: 'revoked',
      dataUrl: '',
      signedAtIso: '',
      updatedAtIso: new Date().toISOString(),
    };
    saveSignInvite(updated);
    res.status(200).json({ ok: true, invite: updated });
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

  // Procura y Logística Module Access Control Routes
  app.get('/api/procura-auth/status', (_req: Request, res: Response) => {
    const envPass = getEnvProcuraPasscode();
    const claimed = loadClaimedProcuraAuth();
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

  app.post('/api/procura-auth/claim', (req: Request, res: Response) => {
    const clientIp = req.ip || 'unknown';
    if (!checkAuthRateLimit(clientIp)) {
      res.status(429).json({
        ok: false,
        error: 'Demasiados intentos. Espera unos minutos antes de reintentar.',
      });
      return;
    }

    if (getEnvProcuraPasscode() || loadClaimedProcuraAuth()) {
      res.status(409).json({
        ok: false,
        error: 'La clave de acceso de Procura ya fue configurada.',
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
      fs.writeFileSync(PROCURA_AUTH_FILE, JSON.stringify(record), {
        mode: 0o600,
        flag: 'wx',
      });
      const token = signProcuraSessionToken();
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

  app.post('/api/procura-auth/verify', (req: Request, res: Response) => {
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

    const envPass = getEnvProcuraPasscode();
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
        token: signProcuraSessionToken(),
      });
      return;
    }

    const claimed = loadClaimedProcuraAuth();
    if (!claimed) {
      res.status(409).json({
        ok: false,
        error: 'Aún no se ha configurado la clave inicial de Procura.',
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
      token: signProcuraSessionToken(),
    });
  });

  app.get('/api/procura-auth/session', (req: Request, res: Response) => {
    const token = extractBearerToken(req);
    if (!verifyProcuraSessionToken(token)) {
      res.status(401).json({
        ok: false,
        error: 'Sesión bloqueada o expirada.',
      });
      return;
    }
    res.status(200).json({ ok: true });
  });

  // Reportes Diarios Module Access Control Routes
  app.get('/api/reportes-auth/status', (_req: Request, res: Response) => {
    const envPass = getEnvReportesPasscode();
    const claimed = loadClaimedReportesAuth();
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

  app.post('/api/reportes-auth/claim', (req: Request, res: Response) => {
    const clientIp = req.ip || 'unknown';
    if (!checkAuthRateLimit(clientIp)) {
      res.status(429).json({
        ok: false,
        error: 'Demasiados intentos. Espera unos minutos antes de reintentar.',
      });
      return;
    }

    if (getEnvReportesPasscode() || loadClaimedReportesAuth()) {
      res.status(409).json({
        ok: false,
        error: 'La clave de acceso de Reportes Diarios ya fue configurada.',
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
      fs.writeFileSync(REPORTES_AUTH_FILE, JSON.stringify(record), {
        mode: 0o600,
        flag: 'wx',
      });
      const token = signReportesSessionToken();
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

  app.post('/api/reportes-auth/verify', (req: Request, res: Response) => {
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

    const envPass = getEnvReportesPasscode();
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
        token: signReportesSessionToken(),
      });
      return;
    }

    const claimed = loadClaimedReportesAuth();
    if (!claimed) {
      res.status(409).json({
        ok: false,
        error: 'Aún no se ha configurado la clave inicial de Reportes Diarios.',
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
      token: signReportesSessionToken(),
    });
  });

  app.get('/api/reportes-auth/session', (req: Request, res: Response) => {
    const token = extractBearerToken(req);
    if (!verifyReportesSessionToken(token)) {
      res.status(401).json({
        ok: false,
        error: 'Sesión bloqueada o expirada.',
      });
      return;
    }
    res.status(200).json({ ok: true });
  });

  // Publish Optimizer & Cache Cleanup Auth + API Routes
  app.use('/api/publish-optimizer', (_req: Request, res: Response, next) => {
    res.setHeader('Cache-Control', 'no-store');
    next();
  });

  app.get('/api/publish-optimizer/auth/status', (_req: Request, res: Response) => {
    const envPass = getEnvPublishOptimizerPasscode();
    const claimed = loadClaimedPublishOptimizerAuth();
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

  app.post('/api/publish-optimizer/auth/claim', (req: Request, res: Response) => {
    const clientIp = req.ip || 'unknown';
    if (!checkAuthRateLimit(clientIp)) {
      res.status(429).json({
        ok: false,
        error: 'Demasiados intentos. Espera unos minutos antes de reintentar.',
      });
      return;
    }

    if (getEnvPublishOptimizerPasscode() || loadClaimedPublishOptimizerAuth()) {
      res.status(409).json({
        ok: false,
        error: 'La clave del optimizador ya fue configurada.',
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
      fs.writeFileSync(PUBLISH_OPTIMIZER_AUTH_FILE, JSON.stringify(record), {
        mode: 0o600,
        flag: 'wx',
      });
      authAttemptsByIp.delete(clientIp);
      const token = signPublishOptimizerSessionToken();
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

  app.post('/api/publish-optimizer/auth/verify', (req: Request, res: Response) => {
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

    const envPass = getEnvPublishOptimizerPasscode();
    if (envPass) {
      if (!verifyPasscodeAgainstEnv(rawPasscode, envPass)) {
        res.status(401).json({
          ok: false,
          error: 'Clave incorrecta. Verifica la clave e intenta nuevamente.',
        });
        return;
      }
      authAttemptsByIp.delete(clientIp);
      res.status(200).json({
        ok: true,
        token: signPublishOptimizerSessionToken(),
      });
      return;
    }

    const claimed = loadClaimedPublishOptimizerAuth();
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

    authAttemptsByIp.delete(clientIp);
    res.status(200).json({
      ok: true,
      token: signPublishOptimizerSessionToken(),
    });
  });

  app.get('/api/publish-optimizer/auth/session', (req: Request, res: Response) => {
    const token = extractBearerToken(req);
    if (!verifyPublishOptimizerSessionToken(token)) {
      res.status(401).json({
        ok: false,
        error: 'Sesión bloqueada o expirada.',
      });
      return;
    }
    res.status(200).json({ ok: true });
  });

  app.post('/api/publish-optimizer/auth/logout', (req: Request, res: Response) => {
    const token = extractBearerToken(req);
    if (token) {
      revokePublishOptimizerSessionToken(token);
    }
    res.status(200).json({ ok: true });
  });

  app.get('/api/publish-optimizer/inspect', (req: Request, res: Response) => {
    const token = extractBearerToken(req);
    if (!verifyPublishOptimizerSessionToken(token)) {
      res.status(401).json({
        ok: false,
        error: 'Sesión no autorizada. Ingresa la clave primero.',
      });
      return;
    }

    const clientIp = req.ip || 'unknown';
    if (!checkOptimizerActionRateLimit(clientIp)) {
      res.status(429).json({
        ok: false,
        error: 'Demasiadas consultas en poco tiempo. Espera unos minutos.',
      });
      return;
    }

    try {
      const inspection = inspectPublishWorkspace(process.cwd());
      res.status(200).json({
        ok: true,
        inspection,
      });
    } catch {
      res.status(500).json({
        ok: false,
        error: 'No se pudo analizar el peso del proyecto.',
      });
    }
  });

  app.post('/api/publish-optimizer/apply', (req: Request, res: Response) => {
    const token = extractBearerToken(req);
    if (!verifyPublishOptimizerSessionToken(token)) {
      res.status(401).json({
        ok: false,
        error: 'Sesión no autorizada. Ingresa la clave primero.',
      });
      return;
    }

    const clientIp = req.ip || 'unknown';
    if (!checkOptimizerActionRateLimit(clientIp)) {
      res.status(429).json({
        ok: false,
        error: 'Demasiadas operaciones seguidas. Espera unos minutos.',
      });
      return;
    }

    const body = req.body as {
      deletePaths?: unknown;
      cleanServerCacheIds?: unknown;
      updateGitignore?: unknown;
      generateDockerfile?: unknown;
    } | null;

    const rawDeletePaths = Array.isArray(body?.deletePaths)
      ? body.deletePaths.filter((p): p is string => typeof p === 'string').slice(0, 500)
      : [];
    const rawCacheIds = Array.isArray(body?.cleanServerCacheIds)
      ? body.cleanServerCacheIds.filter((c): c is string => typeof c === 'string').slice(0, 20)
      : [];
    const updateGitignore = body?.updateGitignore === true;
    const generateDockerfile = body?.generateDockerfile === true;

    const rootDir = path.resolve(process.cwd());
    const publicDir = path.resolve(rootDir, 'public');
    const distDir = path.resolve(rootDir, 'dist');

    let publicRealRoot: string;
    try {
      publicRealRoot = fs.realpathSync(publicDir);
    } catch {
      res.status(500).json({
        ok: false,
        error: 'No se encontró la carpeta public/ en el servidor.',
      });
      return;
    }

    let distRealRoot: string | null = null;
    try {
      if (fs.existsSync(distDir)) {
        distRealRoot = fs.realpathSync(distDir);
      }
    } catch {
      distRealRoot = null;
    }

    const deletedPaths: string[] = [];
    const cleanedCaches: string[] = [];
    const errors: string[] = [];
    let freedPublicBytes = 0;
    let freedServerCacheBytes = 0;

    for (const rawRel of rawDeletePaths) {
      const cleanRel = rawRel.trim();
      if (
        !cleanRel ||
        cleanRel.length > 320 ||
        cleanRel.includes('\0') ||
        cleanRel.includes('\\') ||
        cleanRel.includes('..') ||
        path.isAbsolute(cleanRel)
      ) {
        errors.push(`Ruta rechazada por seguridad: ${rawRel}`);
        continue;
      }

      const targetPath = path.resolve(publicRealRoot, cleanRel);
      if (!targetPath.startsWith(publicRealRoot + path.sep)) {
        errors.push(`Ruta fuera de public/: ${cleanRel}`);
        continue;
      }

      try {
        if (!fs.existsSync(targetPath)) {
          continue;
        }
        const stat = fs.lstatSync(targetPath);
        if (stat.isSymbolicLink() || !stat.isFile()) {
          errors.push(`Elemento omitido (no es archivo regular): ${cleanRel}`);
          continue;
        }
        const parentReal = fs.realpathSync(path.dirname(targetPath));
        if (parentReal !== publicRealRoot && !parentReal.startsWith(publicRealRoot + path.sep)) {
          errors.push(`Enlace simbólico fuera de public/: ${cleanRel}`);
          continue;
        }

        fs.unlinkSync(targetPath);
        deletedPaths.push(cleanRel);
        freedPublicBytes += stat.size;

        // Also remove matching stale copy in dist/ if present so dist size updates immediately
        if (distRealRoot) {
          const distTarget = path.resolve(distRealRoot, cleanRel);
          if (distTarget.startsWith(distRealRoot + path.sep) && fs.existsSync(distTarget)) {
            const distStat = fs.lstatSync(distTarget);
            if (!distStat.isSymbolicLink() && distStat.isFile()) {
              const distParentReal = fs.realpathSync(path.dirname(distTarget));
              if (
                distParentReal === distRealRoot ||
                distParentReal.startsWith(distRealRoot + path.sep)
              ) {
                fs.unlinkSync(distTarget);
              }
            }
          }
        }
      } catch {
        errors.push(`No se pudo eliminar: ${cleanRel}`);
      }
    }

    for (const cacheId of rawCacheIds) {
      const spec = SERVER_CACHE_TARGETS.find((t) => t.id === cacheId);
      if (!spec) {
        errors.push(`Caché de servidor no reconocida: ${cacheId}`);
        continue;
      }
      const cacheTarget = path.resolve(rootDir, spec.relPath);
      if (!cacheTarget.startsWith(rootDir + path.sep)) {
        errors.push(`Ruta de caché rechazada: ${spec.relPath}`);
        continue;
      }
      try {
        if (!fs.existsSync(cacheTarget)) {
          continue;
        }
        const stat = fs.lstatSync(cacheTarget);
        if (stat.isSymbolicLink()) {
          errors.push(`Enlace simbólico omitido: ${spec.relPath}`);
          continue;
        }
        const beforeBytes = getPathTotalBytesSafe(cacheTarget);
        fs.rmSync(cacheTarget, { recursive: true, force: true });
        cleanedCaches.push(spec.relPath);
        freedServerCacheBytes += beforeBytes;
      } catch {
        errors.push(`No se pudo limpiar caché: ${spec.relPath}`);
      }
    }

    let gitignoreUpdated = false;
    if (updateGitignore) {
      try {
        const gitignorePath = path.join(rootDir, '.gitignore');
        const current = fs.existsSync(gitignorePath)
          ? fs.readFileSync(gitignorePath, 'utf8')
          : '';
        const lines = current.split(/\r?\n/).map((l) => l.trim());
        const toAppend: string[] = [];
        if (!lines.some((l) => l === '.aistudio' || l === '.aistudio/')) {
          toAppend.push('.aistudio/');
        }
        if (!lines.some((l) => l === 'dev-dist' || l === 'dev-dist/')) {
          toAppend.push('dev-dist/');
        }
        if (toAppend.length > 0) {
          const separator = current.length > 0 && !current.endsWith('\n') ? '\n' : '';
          const nextContent = `${current}${separator}\n# AI Studio session files & Vite PWA dev cache\n${toAppend.join('\n')}\n`;
          fs.writeFileSync(gitignorePath, nextContent, 'utf8');
          gitignoreUpdated = true;
        }
      } catch {
        errors.push('No se pudo actualizar .gitignore.');
      }
    }

    let dockerfileWritten = false;
    let dockerignoreUpdated = false;
    if (generateDockerfile) {
      try {
        const dockerfilePath = path.join(rootDir, 'Dockerfile');
        fs.writeFileSync(dockerfilePath, OPTIMIZED_MULTISTAGE_DOCKERFILE, 'utf8');
        dockerfileWritten = true;

        const dockerignorePath = path.join(rootDir, '.dockerignore');
        const currentDockerignore = fs.existsSync(dockerignorePath)
          ? fs.readFileSync(dockerignorePath, 'utf8')
          : '';
        const dLines = currentDockerignore.split(/\r?\n/).map((l) => l.trim());
        const dAppend: string[] = [];
        if (!dLines.some((l) => l === '.aistudio' || l === '.aistudio/')) {
          dAppend.push('.aistudio/');
        }
        if (!dLines.some((l) => l === 'dist' || l === 'dist/')) {
          dAppend.push('dist/');
        }
        if (dAppend.length > 0) {
          const sep =
            currentDockerignore.length > 0 && !currentDockerignore.endsWith('\n') ? '\n' : '';
          fs.writeFileSync(
            dockerignorePath,
            `${currentDockerignore}${sep}${dAppend.join('\n')}\n`,
            'utf8'
          );
          dockerignoreUpdated = true;
        }
      } catch {
        errors.push('No se pudo generar el archivo Dockerfile o .dockerignore.');
      }
    }

    try {
      const inspection = inspectPublishWorkspace(rootDir);
      res.status(200).json({
        ok: true,
        applied: {
          deletedCount: deletedPaths.length,
          freedPublicBytes,
          deletedPaths,
          cleanedCaches,
          freedServerCacheBytes,
          gitignoreUpdated,
          dockerfileWritten,
          dockerignoreUpdated,
          errors,
        },
        inspection,
      });
    } catch {
      res.status(500).json({
        ok: false,
        error: 'Se aplicaron cambios, pero falló la re-lectura de tamaños.',
      });
    }
  });

  // Live BCV Official Exchange Rate (Bs / USD) with in-memory cache + current date tracking
  interface CachedBcvRate {
    rateVes: number;
    effectiveDateYmd: string;
    source: string;
    fetchedAtIso: string;
    fetchedAtMs: number;
  }
  let cachedBcvRate: CachedBcvRate | null = null;
  const BCV_CACHE_TTL_MS = 10 * 60 * 1000;

  function getCaracasYmd(): string {
    try {
      const fmt = new Intl.DateTimeFormat('en-CA', {
        timeZone: 'America/Caracas',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
      });
      const ymd = fmt.format(new Date());
      if (/^\d{4}-\d{2}-\d{2}$/.test(ymd)) return ymd;
    } catch {
      // Fallback below
    }
    return new Date().toISOString().slice(0, 10);
  }

  async function fetchLiveBcvFromProviders(): Promise<CachedBcvRate | null> {
    const todayYmd = getCaracasYmd();
    try {
      const r = await fetch('https://ve.dolarapi.com/v1/dolares/oficial', {
        signal: AbortSignal.timeout(6000),
      });
      if (r.ok) {
        const data = (await r.json()) as {
          promedio?: number;
          venta?: number;
          fechaActualizacion?: string;
        };
        const rawRate = Number(data.promedio || data.venta || 0);
        if (Number.isFinite(rawRate) && rawRate > 0) {
          const rawDate =
            typeof data.fechaActualizacion === 'string' &&
            /^\d{4}-\d{2}-\d{2}/.test(data.fechaActualizacion)
              ? data.fechaActualizacion.slice(0, 10)
              : todayYmd;
          return {
            rateVes: Math.round(rawRate * 10000) / 10000,
            effectiveDateYmd: todayYmd >= rawDate ? todayYmd : rawDate,
            source: 'BCV Oficial (ve.dolarapi.com)',
            fetchedAtIso: new Date().toISOString(),
            fetchedAtMs: Date.now(),
          };
        }
      }
    } catch {
      // Fall through to secondary provider
    }

    try {
      const r2 = await fetch('https://open.er-api.com/v6/latest/USD', {
        signal: AbortSignal.timeout(6000),
      });
      if (r2.ok) {
        const data2 = (await r2.json()) as { rates?: { VES?: number } };
        const ves = Number(data2?.rates?.VES || 0);
        if (Number.isFinite(ves) && ves > 0) {
          return {
            rateVes: Math.round(ves * 10000) / 10000,
            effectiveDateYmd: todayYmd,
            source: 'Referencia VES (open.er-api)',
            fetchedAtIso: new Date().toISOString(),
            fetchedAtMs: Date.now(),
          };
        }
      }
    } catch {
      // Ignore secondary failure
    }
    return null;
  }

  app.get('/api/bcv-rate', async (req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store');
    const force = req.query.refresh === '1' || req.query.force === '1';
    const todayYmd = getCaracasYmd();
    if (
      !force &&
      cachedBcvRate &&
      Date.now() - cachedBcvRate.fetchedAtMs < BCV_CACHE_TTL_MS &&
      cachedBcvRate.effectiveDateYmd === todayYmd
    ) {
      res.status(200).json({ ok: true, ...cachedBcvRate, cached: true });
      return;
    }

    const fresh = await fetchLiveBcvFromProviders();
    if (fresh) {
      cachedBcvRate = fresh;
      res.status(200).json({ ok: true, ...fresh, cached: false });
      return;
    }

    if (cachedBcvRate) {
      res.status(200).json({
        ok: true,
        ...cachedBcvRate,
        effectiveDateYmd: todayYmd,
        cached: true,
        stale: true,
      });
      return;
    }

    res.status(503).json({
      ok: false,
      error: 'No se pudo consultar la tasa BCV en línea en este momento.',
    });
  });

  // Persisted Monotonic Correlative Sequence for N° ORDEN DE COMPRA
  const OC_CORRELATIVE_FILE = path.resolve(os.tmpdir(), 'sgm_api653_oc_correlative.json');
  function readServerOcCorrelative(): number {
    try {
      if (fs.existsSync(OC_CORRELATIVE_FILE)) {
        const parsed = JSON.parse(fs.readFileSync(OC_CORRELATIVE_FILE, 'utf8')) as {
          lastSeq?: number;
        };
        if (typeof parsed.lastSeq === 'number' && Number.isFinite(parsed.lastSeq) && parsed.lastSeq >= 1) {
          return Math.floor(parsed.lastSeq);
        }
      }
    } catch {
      // ignore
    }
    return 1;
  }
  function writeServerOcCorrelative(seq: number): number {
    const clean = Math.max(1, Math.floor(seq));
    try {
      fs.writeFileSync(
        OC_CORRELATIVE_FILE,
        JSON.stringify({ lastSeq: clean, updatedAtIso: new Date().toISOString() }),
        { mode: 0o600 }
      );
    } catch {
      // ignore
    }
    return clean;
  }

  app.get('/api/procura/oc-correlative', (_req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store');
    const lastSeq = readServerOcCorrelative();
    const year = Number(getCaracasYmd().slice(0, 4)) || 2026;
    res.status(200).json({
      ok: true,
      lastSeq,
      nextSeq: lastSeq + 1,
      nextCode: `OC-${year}-${String(lastSeq + 1).padStart(5, '0')}`,
    });
  });

  app.post('/api/procura/oc-correlative', (req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store');
    const action = req.body?.action === 'allocate' ? 'allocate' : 'sync';
    const clientSeqRaw = Number(req.body?.seq || 0);
    const clientSeq = Number.isFinite(clientSeqRaw) && clientSeqRaw > 0 ? Math.floor(clientSeqRaw) : 1;
    const current = readServerOcCorrelative();
    const base = Math.max(current, clientSeq);
    const nextSeq = action === 'allocate' ? base + 1 : base;
    const savedSeq = writeServerOcCorrelative(nextSeq);
    const year = Number(getCaracasYmd().slice(0, 4)) || 2026;
    res.status(200).json({
      ok: true,
      lastSeq: savedSeq,
      code: `OC-${year}-${String(savedSeq).padStart(5, '0')}`,
      nextCode: `OC-${year}-${String(savedSeq + 1).padStart(5, '0')}`,
    });
  });

  /* ============================================================================
   * DIRECT MULTI-DEVICE SHARED SYNC (/api/shared-sync/*)
   * Works automatically on any phone, tablet, or desktop without Google Sign-In.
   * ============================================================================ */
  const SHARED_SYNC_DIR = path.resolve(os.tmpdir(), 'sgm_api653_shared_sync');
  const SHARED_LIBRO_FILE = path.join(SHARED_SYNC_DIR, 'libro_obras_pages.json');
  const SAFE_ID_RE = /^[a-zA-Z0-9_-]{1,128}$/;
  const ALLOWED_SHARED_STORE_KEYS = new Set<string>([
    'workspace_config',
    'work_orders',
    'custom_activities',
    'personnel',
    'attendance',
    'siaho_incidents',
    'siaho_unsafe_acts',
    'siaho_epp',
    'siaho_daily_talks',
    'tank_evaluations',
    'qa_reports',
    'operational_formats',
    'scada_alarms',
    'consumable_logs',
    'replenishment_orders',
    'material_receipts',
    'normative_procurement',
    'corrective_reports',
    'hydrostatic_reports',
    'tpm_audit',
    'archive_folders',
    'archive_files',
    'archive_movements',
    'libro_obras_config',
    't2301_valuaciones',
  ]);

  interface SharedLibroStore {
    pages: Record<string, Record<string, unknown>>;
    deletedIds: Record<string, string>;
    version: number;
    updatedAtIso: string;
  }

  interface SharedGenericStore {
    data: unknown;
    version: number;
    updatedAtIso: string;
  }

  const sseSyncClients = new Set<Response>();

  const ensureSharedSyncDir = (): void => {
    try {
      if (!fs.existsSync(SHARED_SYNC_DIR)) {
        fs.mkdirSync(SHARED_SYNC_DIR, { recursive: true, mode: 0o700 });
      }
    } catch {
      // Fallback to in-memory only if tmpdir creation fails
    }
  };

  const writeJsonAtomic = (filePath: string, value: unknown): void => {
    ensureSharedSyncDir();
    const tmpPath = `${filePath}.${process.pid}.${Date.now()}.tmp`;
    fs.writeFileSync(tmpPath, JSON.stringify(value), { mode: 0o600 });
    fs.renameSync(tmpPath, filePath);
  };

  const broadcastSharedSyncEvent = (payload: {
    keys: string[];
    clientId?: string;
    version: number;
    updatedAtIso: string;
  }): void => {
    const chunk = `data: ${JSON.stringify({ type: 'store-updated', ...payload })}\n\n`;
    sseSyncClients.forEach((clientRes) => {
      try {
        clientRes.write(chunk);
      } catch {
        sseSyncClients.delete(clientRes);
      }
    });
  };

  const loadSharedLibroStore = (): SharedLibroStore => {
    try {
      if (fs.existsSync(SHARED_LIBRO_FILE)) {
        const parsed = JSON.parse(fs.readFileSync(SHARED_LIBRO_FILE, 'utf8')) as Partial<SharedLibroStore>;
        if (parsed && typeof parsed === 'object' && parsed.pages && typeof parsed.pages === 'object') {
          return {
            pages: parsed.pages,
            deletedIds:
              parsed.deletedIds && typeof parsed.deletedIds === 'object' ? parsed.deletedIds : {},
            version: typeof parsed.version === 'number' ? parsed.version : 1,
            updatedAtIso:
              typeof parsed.updatedAtIso === 'string' ? parsed.updatedAtIso : new Date().toISOString(),
          };
        }
      }
    } catch {
      // Return empty store if unreadable
    }
    return {
      pages: {},
      deletedIds: {},
      version: 0,
      updatedAtIso: '',
    };
  };

  let sharedLibroMem: SharedLibroStore = loadSharedLibroStore();

  const saveSharedLibroStore = (next: SharedLibroStore): void => {
    sharedLibroMem = next;
    try {
      writeJsonAtomic(SHARED_LIBRO_FILE, next);
    } catch {
      // Keep running in memory if disk write fails
    }
  };

  const genericStoreMem = new Map<string, SharedGenericStore>();

  const getSharedStoreFilePath = (storeKey: string): string =>
    path.join(SHARED_SYNC_DIR, `store_${storeKey}.json`);

  const loadSharedGenericStore = (storeKey: string): SharedGenericStore | null => {
    const cached = genericStoreMem.get(storeKey);
    if (cached) return cached;
    try {
      const filePath = getSharedStoreFilePath(storeKey);
      if (fs.existsSync(filePath)) {
        const parsed = JSON.parse(fs.readFileSync(filePath, 'utf8')) as Partial<SharedGenericStore>;
        if (parsed && typeof parsed === 'object' && 'data' in parsed) {
          const loaded: SharedGenericStore = {
            data: parsed.data,
            version: typeof parsed.version === 'number' ? parsed.version : 1,
            updatedAtIso:
              typeof parsed.updatedAtIso === 'string' ? parsed.updatedAtIso : new Date().toISOString(),
          };
          genericStoreMem.set(storeKey, loaded);
          return loaded;
        }
      }
    } catch {
      // Ignore corrupt store file
    }
    return null;
  };

  const saveSharedGenericStore = (storeKey: string, next: SharedGenericStore): void => {
    genericStoreMem.set(storeKey, next);
    try {
      writeJsonAtomic(getSharedStoreFilePath(storeKey), next);
    } catch {
      // Keep running in memory if disk write fails
    }
  };

  const sortSharedLibroPages = (pagesMap: Record<string, Record<string, unknown>>) =>
    Object.values(pagesMap)
      .filter((p) => p && typeof p === 'object' && typeof p.id === 'string')
      .sort((a, b) => String(b.updatedAt || '').localeCompare(String(a.updatedAt || '')));

  app.get('/api/shared-sync/events', (req: Request, res: Response) => {
    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders?.();
    res.write(`data: ${JSON.stringify({ type: 'connected', ts: new Date().toISOString() })}\n\n`);

    sseSyncClients.add(res);
    const keepAlive = setInterval(() => {
      try {
        res.write(': ping\n\n');
      } catch {
        clearInterval(keepAlive);
        sseSyncClients.delete(res);
      }
    }, 25000);

    req.on('close', () => {
      clearInterval(keepAlive);
      sseSyncClients.delete(res);
    });
  });

  app.get('/api/shared-sync/snapshot', (_req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store');
    const versions: Record<string, { version: number; updatedAtIso: string }> = {
      libro_obras_pages: {
        version: sharedLibroMem.version,
        updatedAtIso: sharedLibroMem.updatedAtIso,
      },
    };
    ALLOWED_SHARED_STORE_KEYS.forEach((key) => {
      const store = loadSharedGenericStore(key);
      if (store) {
        versions[key] = { version: store.version, updatedAtIso: store.updatedAtIso };
      }
    });
    res.status(200).json({ ok: true, versions });
  });

  app.get('/api/shared-sync/batch', (req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store');
    const versions: Record<string, { version: number; updatedAtIso: string }> = {
      libro_obras_pages: {
        version: sharedLibroMem.version,
        updatedAtIso: sharedLibroMem.updatedAtIso,
      },
    };
    const rawKeys = typeof req.query.keys === 'string' ? req.query.keys : '';
    const requestedKeys = rawKeys
      ? rawKeys
          .split(',')
          .map((k) => k.trim())
          .filter(Boolean)
      : null;
    const requestedSet = requestedKeys ? new Set(requestedKeys) : null;

    const stores: Record<string, { exists: boolean; data: unknown | null; version: number; updatedAtIso: string }> = {};
    ALLOWED_SHARED_STORE_KEYS.forEach((key) => {
      const store = loadSharedGenericStore(key);
      if (store) {
        versions[key] = { version: store.version, updatedAtIso: store.updatedAtIso };
      }
      if (!requestedSet || requestedSet.has(key)) {
        stores[key] = store
          ? { exists: true, data: store.data, version: store.version, updatedAtIso: store.updatedAtIso }
          : { exists: false, data: null, version: 0, updatedAtIso: '' };
      }
    });

    const includeLibro = !requestedSet || requestedSet.has('libro_obras_pages');
    res.status(200).json({
      ok: true,
      versions,
      ...(includeLibro
        ? {
            libroObras: {
              ok: true,
              pages: sortSharedLibroPages(sharedLibroMem.pages),
              deletedIds: sharedLibroMem.deletedIds,
              version: sharedLibroMem.version,
              updatedAtIso: sharedLibroMem.updatedAtIso,
            },
          }
        : {}),
      stores,
    });
  });

  app.get('/api/shared-sync/libro-obras', (_req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store');
    res.status(200).json({
      ok: true,
      pages: sortSharedLibroPages(sharedLibroMem.pages),
      deletedIds: sharedLibroMem.deletedIds,
      version: sharedLibroMem.version,
      updatedAtIso: sharedLibroMem.updatedAtIso,
    });
  });

  app.post('/api/shared-sync/libro-obras', (req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store');
    const body = (req.body && typeof req.body === 'object' ? req.body : {}) as {
      pages?: unknown;
      clientId?: unknown;
    };
    const incoming = Array.isArray(body.pages) ? body.pages : [];
    const clientId = typeof body.clientId === 'string' ? body.clientId.slice(0, 80) : undefined;
    const nowIso = new Date().toISOString();

    const nextPages: Record<string, Record<string, unknown>> = { ...sharedLibroMem.pages };
    const nextDeleted: Record<string, string> = { ...sharedLibroMem.deletedIds };
    let changed = false;

    for (const raw of incoming.slice(0, 500)) {
      if (!raw || typeof raw !== 'object' || Array.isArray(raw)) continue;
      const item = raw as Record<string, unknown>;
      const id = typeof item.id === 'string' ? item.id.trim() : '';
      if (!SAFE_ID_RE.test(id)) continue;

      const incomingTs = typeof item.updatedAt === 'string' && item.updatedAt ? item.updatedAt : nowIso;
      const deletedTs = nextDeleted[id];
      if (deletedTs && incomingTs <= deletedTs) {
        continue;
      }

      const existing = nextPages[id];
      const existingTs =
        existing && typeof existing.updatedAt === 'string' ? existing.updatedAt : '';
      if (!existing || incomingTs > existingTs) {
        nextPages[id] = { ...item, id, updatedAt: incomingTs };
        if (deletedTs) delete nextDeleted[id];
        changed = true;
      }
    }

    // Keep at most 500 newest pages
    const sorted = sortSharedLibroPages(nextPages);
    if (sorted.length > 500) {
      const trimmed: Record<string, Record<string, unknown>> = {};
      sorted.slice(0, 500).forEach((p) => {
        trimmed[String(p.id)] = p;
      });
      Object.keys(nextPages).forEach((k) => delete nextPages[k]);
      Object.assign(nextPages, trimmed);
    }

    if (changed) {
      const nextStore: SharedLibroStore = {
        pages: nextPages,
        deletedIds: nextDeleted,
        version: sharedLibroMem.version + 1,
        updatedAtIso: nowIso,
      };
      saveSharedLibroStore(nextStore);
      broadcastSharedSyncEvent({
        keys: ['libro_obras_pages'],
        clientId,
        version: nextStore.version,
        updatedAtIso: nowIso,
      });
    }

    res.status(200).json({
      ok: true,
      changed,
      pages: sortSharedLibroPages(sharedLibroMem.pages),
      deletedIds: sharedLibroMem.deletedIds,
      version: sharedLibroMem.version,
      updatedAtIso: sharedLibroMem.updatedAtIso,
    });
  });

  app.delete('/api/shared-sync/libro-obras/:pageId', (req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store');
    const pageId = String(req.params.pageId || '').trim();
    if (!SAFE_ID_RE.test(pageId)) {
      res.status(400).json({ ok: false, error: 'ID de página inválido.' });
      return;
    }
    const clientId =
      typeof req.query.clientId === 'string' ? req.query.clientId.slice(0, 80) : undefined;
    const nowIso = new Date().toISOString();
    const nextPages: Record<string, Record<string, unknown>> = { ...sharedLibroMem.pages };
    delete nextPages[pageId];
    const nextDeleted: Record<string, string> = {
      ...sharedLibroMem.deletedIds,
      [pageId]: nowIso,
    };

    const nextStore: SharedLibroStore = {
      pages: nextPages,
      deletedIds: nextDeleted,
      version: sharedLibroMem.version + 1,
      updatedAtIso: nowIso,
    };
    saveSharedLibroStore(nextStore);
    broadcastSharedSyncEvent({
      keys: ['libro_obras_pages'],
      clientId,
      version: nextStore.version,
      updatedAtIso: nowIso,
    });

    res.status(200).json({
      ok: true,
      pageId,
      version: nextStore.version,
      updatedAtIso: nowIso,
    });
  });

  app.get('/api/shared-sync/store/:storeKey', (req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store');
    const storeKey = String(req.params.storeKey || '').trim();
    if (!ALLOWED_SHARED_STORE_KEYS.has(storeKey)) {
      res.status(400).json({ ok: false, error: 'Clave de sincronización inválida.' });
      return;
    }
    const current = loadSharedGenericStore(storeKey);
    if (!current) {
      res.status(200).json({ ok: true, storeKey, exists: false, data: null, version: 0, updatedAtIso: '' });
      return;
    }
    res.status(200).json({
      ok: true,
      storeKey,
      exists: true,
      data: current.data,
      version: current.version,
      updatedAtIso: current.updatedAtIso,
    });
  });

  app.put('/api/shared-sync/store/:storeKey', (req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store');
    const storeKey = String(req.params.storeKey || '').trim();
    if (!ALLOWED_SHARED_STORE_KEYS.has(storeKey)) {
      res.status(400).json({ ok: false, error: 'Clave de sincronización inválida.' });
      return;
    }
    const body = (req.body && typeof req.body === 'object' ? req.body : {}) as {
      data?: unknown;
      updatedAtIso?: unknown;
      clientId?: unknown;
    };
    if (!('data' in body)) {
      res.status(400).json({ ok: false, error: 'Falta el campo data.' });
      return;
    }
    const clientId = typeof body.clientId === 'string' ? body.clientId.slice(0, 80) : undefined;
    const nowIso = new Date().toISOString();
    const current = loadSharedGenericStore(storeKey);
    const nextStore: SharedGenericStore = {
      data: body.data,
      version: (current?.version ?? 0) + 1,
      updatedAtIso: nowIso,
    };
    saveSharedGenericStore(storeKey, nextStore);
    broadcastSharedSyncEvent({
      keys: [storeKey],
      clientId,
      version: nextStore.version,
      updatedAtIso: nowIso,
    });
    res.status(200).json({
      ok: true,
      storeKey,
      version: nextStore.version,
      updatedAtIso: nowIso,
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

      avisos.push({
        id: 'ignore_ok',
        severity: 'ok',
        title:
          hasDockerIgnore && hasGcloudIgnore
            ? 'Exclusiones personalizadas activas (.dockerignore y .gcloudignore)'
            : 'Exclusiones automáticas de despliegue activas',
        detail:
          hasDockerIgnore && hasGcloudIgnore
            ? 'node_modules, dev-dist, logs y archivos locales quedan excluidos del paquete de despliegue.'
            : 'Sin archivos Docker/gcloud personalizados en la raíz; el despliegue gestionado excluye node_modules, dist y archivos de sesión automáticamente.',
      });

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

  // ---------------------------------------------------------------------------
  // Remoción de Fibra de Vidrio API 653 — Análisis Gemini y Conversión MP4
  // ---------------------------------------------------------------------------
  app.post('/api/gemini/maintenance-analysis', async (req: Request, res: Response) => {
    const apiKey = (process.env.GEMINI_API_KEY || '').trim();
    if (!apiKey) {
      res.status(503).json({
        ok: false,
        error: 'La clave GEMINI_API_KEY no está configurada en el servidor.',
      });
      return;
    }

    const body = (req.body || {}) as {
      tankScope?: string;
      horizonMonths?: number;
      summary?: Record<string, unknown>;
      records?: Array<Record<string, unknown>>;
    };

    const tankScope =
      typeof body.tankScope === 'string' && body.tankScope.trim()
        ? body.tankScope.trim().slice(0, 32)
        : 'Todos (T-2303, T-2208, T-2209)';
    const horizonMonths =
      typeof body.horizonMonths === 'number' && Number.isFinite(body.horizonMonths)
        ? Math.min(24, Math.max(1, Math.round(body.horizonMonths)))
        : 6;
    const recordsSlice = Array.isArray(body.records) ? body.records.slice(0, 40) : [];

    try {
      const prompt = [
        `Eres el Ingeniero Especialista API 653 / API 650 de Inversora La Experta B.G., C.A. (RIF J-410856882).`,
        `Analiza la campaña de remoción mecánica/térmica controlada de recubrimiento de fibra de vidrio epóxica (FRP 6.03 mm sobre piso ASTM A36), inspección NDT, saneamiento y restitución para los tanques atmosféricos T-2303, T-2208 y T-2209.`,
        `Alcance consultado: ${tankScope}. Horizonte de planificación: ${horizonMonths} meses.`,
        `Resumen de métricas actuales: ${JSON.stringify(body.summary || {})}`,
        `Muestra de órdenes de trabajo actuales (${recordsSlice.length}): ${JSON.stringify(recordsSlice)}`,
        `Genera un informe técnico ejecutivo en español y entre 4 y 6 recomendaciones de órdenes de trabajo (Preventivo y Correctivo) accionables con códigos EDT válidos (ej. 1.2, 2.1, 3.3, 4.1, 5.2), fases (Fase I a Fase V), tanque objetivo (T-2303, T-2208 o T-2209), horas-hombre estimadas, cuadrilla sugerida, materiales y controles SIAHO (API 2015/2016).`,
      ].join('\n\n');

      const geminiRes = await fetch(
        'https://generativelanguage.googleapis.com/v1beta/models/gemini-4-hydrogen:generateContent',
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-goog-api-key': apiKey,
            'User-Agent': 'aistudio-build',
          },
          body: JSON.stringify({
            systemInstruction: {
              parts: [
                {
                  text: 'Responde estrictamente en JSON válido en español técnico de ingeniería de tanques API 653 y seguridad SIAHO API 2015. No inventes datos de sensores externos ni omitas controles atmosféricos.',
                },
              ],
            },
            contents: [
              {
                role: 'user',
                parts: [{ text: prompt }],
              },
            ],
            generationConfig: {
              responseMimeType: 'application/json',
              responseSchema: {
                type: 'OBJECT',
                properties: {
                  executiveSummary: { type: 'STRING' },
                  riskLevel: { type: 'STRING' },
                  hhForecast6Months: { type: 'NUMBER' },
                  keyFindings: {
                    type: 'ARRAY',
                    items: { type: 'STRING' },
                  },
                  recommendations: {
                    type: 'ARRAY',
                    items: {
                      type: 'OBJECT',
                      properties: {
                        tankId: { type: 'STRING' },
                        edtCode: { type: 'STRING' },
                        phase: { type: 'STRING' },
                        maintenanceType: { type: 'STRING' },
                        priority: { type: 'STRING' },
                        title: { type: 'STRING' },
                        component: { type: 'STRING' },
                        specialty: { type: 'STRING' },
                        plannedHh: { type: 'NUMBER' },
                        headcount: { type: 'NUMBER' },
                        justification: { type: 'STRING' },
                        materials: { type: 'STRING' },
                        equipment: { type: 'STRING' },
                      },
                      required: [
                        'tankId',
                        'edtCode',
                        'phase',
                        'maintenanceType',
                        'priority',
                        'title',
                        'component',
                        'specialty',
                        'plannedHh',
                        'headcount',
                        'justification',
                        'materials',
                        'equipment',
                      ],
                    },
                  },
                },
                required: [
                  'executiveSummary',
                  'riskLevel',
                  'hhForecast6Months',
                  'keyFindings',
                  'recommendations',
                ],
              },
            },
          }),
        }
      );

      if (!geminiRes.ok) {
        const errBody = await geminiRes.text().catch(() => '');
        throw new Error(
          `Gemini API HTTP ${geminiRes.status}: ${errBody.slice(0, 240) || geminiRes.statusText}`
        );
      }

      const data = (await geminiRes.json()) as {
        candidates?: Array<{
          content?: {
            parts?: Array<{ text?: string }>;
          };
        }>;
      };
      const rawText = (
        data.candidates?.[0]?.content?.parts?.map((p) => p.text || '').join('') || ''
      ).trim();
      if (!rawText) {
        res.status(502).json({
          ok: false,
          error: 'El modelo de IA devolvió una respuesta vacía.',
        });
        return;
      }

      const parsed = JSON.parse(rawText);
      res.status(200).json({ ok: true, analysis: parsed });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Error consultando el servicio Gemini.';
      console.error('Gemini maintenance-analysis error:', err);
      res.status(502).json({
        ok: false,
        error: `Error al generar análisis predictivo/correctivo: ${msg}`,
      });
    }
  });

  app.post(
    '/api/convert-video-mp4',
    express.raw({ type: ['video/webm', 'application/octet-stream', 'video/*'], limit: '95mb' }),
    async (req: Request, res: Response) => {
      let videoBuffer: Buffer | null = null;
      if (Buffer.isBuffer(req.body) && req.body.length > 0) {
        videoBuffer = req.body;
      } else if (
        req.body &&
        typeof req.body === 'object' &&
        typeof (req.body as { base64?: unknown }).base64 === 'string'
      ) {
        const cleaned = String((req.body as { base64: string }).base64).replace(
          /^data:[^;]+;base64,/,
          ''
        );
        videoBuffer = Buffer.from(cleaned, 'base64');
      }

      if (!videoBuffer || videoBuffer.length < 128) {
        res.status(400).json({
          ok: false,
          error: 'El archivo WebM enviado está vacío o es inválido.',
        });
        return;
      }

      const tmpDir = path.resolve(os.tmpdir(), 'sgm_video_convert');
      fs.mkdirSync(tmpDir, { recursive: true });
      const jobId = crypto.randomUUID();
      const inputPath = path.resolve(tmpDir, `in-${jobId}.webm`);
      const outputPath = path.resolve(tmpDir, `out-${jobId}.mp4`);

      if (!inputPath.startsWith(tmpDir + path.sep) || !outputPath.startsWith(tmpDir + path.sep)) {
        res.status(400).json({ ok: false, error: 'Ruta temporal inválida.' });
        return;
      }

      try {
        fs.writeFileSync(inputPath, videoBuffer);
        await execFileAsync(
          '/usr/bin/ffmpeg',
          [
            '-y',
            '-i',
            inputPath,
            '-c:v',
            'libx264',
            '-preset',
            'veryfast',
            '-crf',
            '22',
            '-pix_fmt',
            'yuv420p',
            '-profile:v',
            'baseline',
            '-level',
            '3.1',
            '-vf',
            'scale=trunc(iw/2)*2:trunc(ih/2)*2',
            '-c:a',
            'aac',
            '-b:a',
            '128k',
            '-movflags',
            '+faststart',
            outputPath,
          ],
          { timeout: 120000, maxBuffer: 16 * 1024 * 1024 }
        );

        const mp4Bytes = fs.readFileSync(outputPath);
        res.setHeader('Content-Type', 'video/mp4');
        res.setHeader(
          'Content-Disposition',
          'attachment; filename="LaExperta_API653_WhatsApp.mp4"'
        );
        res.setHeader('Content-Length', String(mp4Bytes.length));
        res.status(200).send(mp4Bytes);
      } catch (err) {
        console.error('FFmpeg conversion error:', err);
        const msg = err instanceof Error ? err.message : 'Fallo en FFmpeg';
        res.status(500).json({
          ok: false,
          error: `No se pudo convertir el video WebM a MP4 H.264: ${msg}`,
        });
      } finally {
        try {
          if (fs.existsSync(inputPath)) fs.unlinkSync(inputPath);
        } catch {
          // ignore cleanup failure
        }
        try {
          if (fs.existsSync(outputPath)) fs.unlinkSync(outputPath);
        } catch {
          // ignore cleanup failure
        }
      }
    }
  );

  // ---------------------------------------------------------------------------
  // Google Maps Platform Weather API proxy — Planta Guatire (10.4714, -66.5428)
  // Server-side proxy avoids CF1 CORS trap and keeps API credentials off client.
  // ---------------------------------------------------------------------------
  interface CachedWeatherResponse {
    expiresAtMs: number;
    lastFetchedMs: number;
    payload: {
      ok: true;
      city: string;
      region: string;
      currentTime: string | null;
      isDaytime: boolean;
      conditionType: string;
      conditionText: string;
      iconBaseUri: string | null;
      temperatureC: number | null;
      feelsLikeC: number | null;
      relativeHumidity: number | null;
      uvIndex: number | null;
      cloudCover: number | null;
      windKmh: number | null;
      windCardinal: string | null;
      precipitationProbPct: number | null;
      pressureMbar: number | null;
      visibilityKm: number | null;
      fetchedAt: string;
      cached: boolean;
    };
  }

  const WEATHER_CACHE_TTL_MS = 10 * 60 * 1000;
  const WEATHER_MIN_REFRESH_MS = 60 * 1000;
  const GUATIRE_LAT = '10.4714';
  const GUATIRE_LNG = '-66.5428';
  let guatireWeatherCache: CachedWeatherResponse | null = null;

  app.get('/api/weather/guatire', async (req: Request, res: Response) => {
    const forceRefresh = req.query.refresh === '1';
    const now = Date.now();

    if (guatireWeatherCache) {
      const withinTtl = guatireWeatherCache.expiresAtMs > now;
      const withinMinCooldown = now - guatireWeatherCache.lastFetchedMs < WEATHER_MIN_REFRESH_MS;
      if (withinTtl && (!forceRefresh || withinMinCooldown)) {
        res.setHeader('Cache-Control', 'public, max-age=300');
        res.status(200).json({
          ...guatireWeatherCache.payload,
          cached: true,
        });
        return;
      }
    }

    const apiKey = (
      process.env.VITE_GOOGLE_MAPS_API_KEY ||
      process.env.GOOGLE_MAPS_API_KEY ||
      ''
    ).trim();

    if (!apiKey) {
      res.status(503).json({
        ok: false,
        code: 'API_KEY_MISSING',
        error: 'Clave de Google Maps Platform no disponible en el servidor.',
      });
      return;
    }

    try {
      const weatherUrl = new URL('https://weather.googleapis.com/v1/currentConditions:lookup');
      weatherUrl.searchParams.set('key', apiKey);
      weatherUrl.searchParams.set('location.latitude', GUATIRE_LAT);
      weatherUrl.searchParams.set('location.longitude', GUATIRE_LNG);
      weatherUrl.searchParams.set('unitsSystem', 'METRIC');
      weatherUrl.searchParams.set('languageCode', 'es');

      const upstream = await fetch(weatherUrl.toString(), {
        method: 'GET',
        headers: {
          'X-Goog-Maps-Solution-ID': 'gmp_mcp_codeassist_v1_aistudio',
        },
      });

      const body = (await upstream.json().catch(() => null)) as Record<string, unknown> | null;

      if (!upstream.ok) {
        const errObj =
          body && typeof body.error === 'object' && body.error !== null
            ? (body.error as { status?: string; message?: string })
            : null;
        if (upstream.status === 429 || errObj?.status === 'RESOURCE_EXHAUSTED') {
          res.status(429).json({
            ok: false,
            code: 'QUOTA_EXCEEDED',
            error: {
              status: 'RESOURCE_EXHAUSTED',
              message: errObj?.message || 'Google Maps Platform Weather API quota exceeded.',
            },
          });
          return;
        }
        res.status(upstream.status >= 400 && upstream.status < 600 ? upstream.status : 502).json({
          ok: false,
          code: 'UPSTREAM_ERROR',
          error: errObj?.message || `Error consultando clima de Guatire (HTTP ${upstream.status}).`,
        });
        return;
      }

      if (!body) {
        res.status(502).json({
          ok: false,
          code: 'INVALID_RESPONSE',
          error: 'Respuesta vacía del servicio meteorológico.',
        });
        return;
      }

      const weatherCondition = (body.weatherCondition ?? {}) as {
        type?: string;
        iconBaseUri?: string;
        description?: { text?: string };
      };
      const temperature = (body.temperature ?? {}) as { degrees?: number };
      const feelsLikeTemperature = (body.feelsLikeTemperature ?? {}) as { degrees?: number };
      const wind = (body.wind ?? {}) as {
        speed?: { value?: number };
        direction?: { cardinal?: string };
      };
      const precipitation = (body.precipitation ?? {}) as {
        probability?: { percent?: number };
      };
      const airPressure = (body.airPressure ?? {}) as {
        meanSeaLevelMillibars?: number;
      };
      const visibility = (body.visibility ?? {}) as {
        distance?: number;
      };

      const iconBaseUri =
        typeof weatherCondition.iconBaseUri === 'string' &&
        weatherCondition.iconBaseUri.startsWith('https://maps.gstatic.com/weather/')
          ? weatherCondition.iconBaseUri
          : null;

      const payload: CachedWeatherResponse['payload'] = {
        ok: true,
        city: 'Guatire',
        region: 'Miranda, VE',
        currentTime: typeof body.currentTime === 'string' ? body.currentTime : null,
        isDaytime: typeof body.isDaytime === 'boolean' ? body.isDaytime : true,
        conditionType:
          typeof weatherCondition.type === 'string' ? weatherCondition.type : 'UNKNOWN',
        conditionText:
          typeof weatherCondition.description?.text === 'string' &&
          weatherCondition.description.text.trim()
            ? weatherCondition.description.text.trim()
            : 'Sin descripción',
        iconBaseUri,
        temperatureC:
          typeof temperature.degrees === 'number' && Number.isFinite(temperature.degrees)
            ? temperature.degrees
            : null,
        feelsLikeC:
          typeof feelsLikeTemperature.degrees === 'number' &&
          Number.isFinite(feelsLikeTemperature.degrees)
            ? feelsLikeTemperature.degrees
            : null,
        relativeHumidity:
          typeof body.relativeHumidity === 'number' && Number.isFinite(body.relativeHumidity)
            ? Math.round(body.relativeHumidity)
            : null,
        uvIndex:
          typeof body.uvIndex === 'number' && Number.isFinite(body.uvIndex)
            ? Math.round(body.uvIndex)
            : null,
        cloudCover:
          typeof body.cloudCover === 'number' && Number.isFinite(body.cloudCover)
            ? Math.round(body.cloudCover)
            : null,
        windKmh:
          typeof wind.speed?.value === 'number' && Number.isFinite(wind.speed.value)
            ? Math.round(wind.speed.value)
            : null,
        windCardinal:
          typeof wind.direction?.cardinal === 'string' ? wind.direction.cardinal : null,
        precipitationProbPct:
          typeof precipitation.probability?.percent === 'number' &&
          Number.isFinite(precipitation.probability.percent)
            ? Math.round(precipitation.probability.percent)
            : null,
        pressureMbar:
          typeof airPressure.meanSeaLevelMillibars === 'number' &&
          Number.isFinite(airPressure.meanSeaLevelMillibars)
            ? Math.round(airPressure.meanSeaLevelMillibars)
            : null,
        visibilityKm:
          typeof visibility.distance === 'number' && Number.isFinite(visibility.distance)
            ? Math.round(visibility.distance)
            : null,
        fetchedAt: new Date(now).toISOString(),
        cached: false,
      };

      guatireWeatherCache = {
        expiresAtMs: now + WEATHER_CACHE_TTL_MS,
        lastFetchedMs: now,
        payload,
      };

      res.setHeader('Cache-Control', 'public, max-age=300');
      res.status(200).json(payload);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Fallo de red al consultar clima.';
      console.error('Weather proxy error (Guatire):', err);
      res.status(502).json({
        ok: false,
        code: 'NETWORK_ERROR',
        error: `No se pudo obtener el clima de Guatire: ${msg}`,
      });
    }
  });

  // =========================================================================
  // Direct Document Email Dispatch (/api/email/status & /api/email/send-document)
  // Supports Resend REST API (RESEND_API_KEY) or SMTP (SMTP_HOST/USER/PASS)
  // =========================================================================
  const emailAttemptsByIp = new Map<string, { count: number; resetAtMs: number }>();
  const EMAIL_RATE_LIMIT_MAX = 20;
  const EMAIL_RATE_LIMIT_WINDOW_MS = 10 * 60 * 1000;
  const EMAIL_MAX_RECIPIENTS = 10;
  const EMAIL_MAX_ATTACHMENTS = 3;
  const EMAIL_MAX_TOTAL_BYTES = 15 * 1024 * 1024; // 15 MB decoded
  const EMAIL_ADDR_RE = /^[a-zA-Z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?(?:\.[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?)+$/;
  const BASE64_RE = /^[A-Za-z0-9+/=\s]+$/;

  function checkEmailRateLimit(ip: string): boolean {
    const now = Date.now();
    const existing = emailAttemptsByIp.get(ip);
    if (!existing || existing.resetAtMs <= now) {
      emailAttemptsByIp.set(ip, { count: 1, resetAtMs: now + EMAIL_RATE_LIMIT_WINDOW_MS });
      return true;
    }
    if (existing.count >= EMAIL_RATE_LIMIT_MAX) {
      return false;
    }
    existing.count += 1;
    return true;
  }

  function isValidEmailAddress(raw: string): boolean {
    const trimmed = raw.trim();
    if (!trimmed || trimmed.length > 254) return false;
    if (/[\r\n<>]/.test(trimmed)) return false;
    return EMAIL_ADDR_RE.test(trimmed);
  }

  function sanitizeHeaderText(raw: string, maxLen: number): string {
    return raw.replace(/[\r\n\0\t]+/g, ' ').replace(/\s{2,}/g, ' ').trim().slice(0, maxLen);
  }

  function sanitizeAttachmentName(raw: string): string {
    const base = raw
      .replace(/[\r\n\0]/g, '')
      .replace(/[\\/]+/g, '_')
      .replace(/\.\.+/g, '.')
      .replace(/["'<>|:*?]/g, '_')
      .trim()
      .slice(0, 140);
    return base || 'documento_sgm_api653.bin';
  }

  function escapeEmailHtml(raw: string): string {
    return raw
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function isAllowedEmailOrigin(req: Request): boolean {
    const requestedWith = String(req.headers['x-requested-with'] || '').trim();
    if (requestedWith === 'XMLHttpRequest') return true;
    const origin = String(req.headers.origin || '').trim();
    if (!origin) return true;
    const forwardedHost = String(req.headers['x-forwarded-host'] || req.headers.host || '')
      .split(',')[0]
      .trim();
    if (!forwardedHost) return true;
    try {
      const originHost = new URL(origin).host;
      return originHost === forwardedHost;
    } catch {
      return false;
    }
  }

  type EmailProviderKind = 'resend' | 'smtp' | 'none';
  let invalidResendKeyHash: string | null = null;

  function normalizeResendApiKey(raw: string): string {
    return raw
      .trim()
      .replace(/^["']+|["']+$/g, '')
      .replace(/^Bearer\s+/i, '')
      .trim();
  }

  function hashSecretValue(value: string): string {
    return crypto.createHash('sha256').update(value).digest('hex');
  }

  function isUsableResendKey(key: string): boolean {
    if (!key) return false;
    if (/^(MY_RESEND|YOUR_RESEND|RESEND_API_KEY|re_x+|changeme|placeholder)/i.test(key)) {
      return false;
    }
    if (key.length < 10) return false;
    if (invalidResendKeyHash && hashSecretValue(key) === invalidResendKeyHash) {
      return false;
    }
    return true;
  }

  function getEmailProviderConfig(): {
    configured: boolean;
    provider: EmailProviderKind;
    fromAddress: string;
  } {
    const resendKey = normalizeResendApiKey(process.env.RESEND_API_KEY || '');
    const envFrom = sanitizeHeaderText(process.env.EMAIL_FROM || '', 180);
    if (isUsableResendKey(resendKey)) {
      return {
        configured: true,
        provider: 'resend',
        fromAddress: envFrom || 'SGM API 653 <onboarding@resend.dev>',
      };
    }

    const smtpHost = (process.env.SMTP_HOST || '').trim();
    const smtpUser = (process.env.SMTP_USER || '').trim();
    const smtpPass = (process.env.SMTP_PASS || '').trim();
    if (smtpHost && smtpUser && smtpPass) {
      const fallbackFrom = isValidEmailAddress(smtpUser)
        ? `SGM API 653 <${smtpUser}>`
        : smtpUser;
      return {
        configured: true,
        provider: 'smtp',
        fromAddress: envFrom || fallbackFrom,
      };
    }

    return {
      configured: false,
      provider: 'none',
      fromAddress: '',
    };
  }

  function buildEmailHtmlBody(params: {
    subject: string;
    message: string;
    moduleTitle: string;
    attachmentNames: string[];
  }): string {
    const messageHtml = escapeEmailHtml(params.message).replace(/\r?\n/g, '<br/>');
    const attachmentsList = params.attachmentNames.length
      ? `<div style="margin-top:16px;padding:12px 14px;background:#f8fafc;border:1px solid #cbd5e1;border-radius:8px;">
           <div style="font-size:12px;font-weight:700;color:#0f172a;margin-bottom:6px;">Documentos adjuntos (${params.attachmentNames.length}):</div>
           <ul style="margin:0;padding-left:18px;font-size:12px;color:#334155;">
             ${params.attachmentNames.map((n) => `<li>${escapeEmailHtml(n)}</li>`).join('')}
           </ul>
         </div>`
      : '';
    return `<!doctype html>
<html lang="es">
  <body style="margin:0;padding:24px;background:#f1f5f9;font-family:Arial,Helvetica,sans-serif;color:#0f172a;">
    <div style="max-width:620px;margin:0 auto;background:#ffffff;border:1px solid #cbd5e1;border-radius:10px;overflow:hidden;">
      <div style="background:#0f172a;color:#ffffff;padding:16px 20px;border-bottom:3px solid #0284c7;">
        <div style="font-size:11px;letter-spacing:0.06em;text-transform:uppercase;color:#93c5fd;font-weight:700;">SGM API 653 · Planta Guatire</div>
        <div style="font-size:16px;font-weight:700;margin-top:4px;">${escapeEmailHtml(params.subject)}</div>
      </div>
      <div style="padding:20px;font-size:13px;line-height:1.55;color:#1e293b;">
        <p style="margin:0 0 12px 0;font-size:12px;color:#475569;"><strong>Módulo de origen:</strong> ${escapeEmailHtml(params.moduleTitle || 'Sistema SGM API 653')}</p>
        <div>${messageHtml || 'Adjunto se remite el documento generado desde el sistema SGM API 653.'}</div>
        ${attachmentsList}
      </div>
      <div style="background:#f8fafc;border-top:1px solid #e2e8f0;padding:12px 20px;font-size:11px;color:#64748b;">
        Enviado desde Inversora La Experta B.G., C.A. · Sistema de Gestión de Mantenimiento API 653.
      </div>
    </div>
  </body>
</html>`;
  }

  app.get('/api/email/status', (_req: Request, res: Response) => {
    const status = getEmailProviderConfig();
    res.setHeader('Cache-Control', 'no-store');
    res.status(200).json({
      ok: true,
      configured: status.configured,
      provider: status.provider,
      fromAddress: status.configured ? status.fromAddress : undefined,
      maxAttachmentMb: 15,
    });
  });

  app.post('/api/email/send-document', async (req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store');

    if (!isAllowedEmailOrigin(req)) {
      res.status(403).json({
        ok: false,
        code: 'FORBIDDEN_ORIGIN',
        error: 'Solicitud rechazada por validación de origen.',
      });
      return;
    }

    const clientIp = String(
      (req.headers['x-forwarded-for'] as string | undefined)?.split(',')[0]?.trim() ||
        req.socket.remoteAddress ||
        'unknown'
    );
    if (!checkEmailRateLimit(clientIp)) {
      res.status(429).json({
        ok: false,
        code: 'RATE_LIMITED',
        error: 'Demasiados envíos en pocos minutos. Intente nuevamente en unos minutos.',
      });
      return;
    }

    const body = (req.body ?? {}) as {
      to?: unknown;
      subject?: unknown;
      message?: unknown;
      moduleTitle?: unknown;
      attachments?: unknown;
    };

    const rawToList: string[] = Array.isArray(body.to)
      ? body.to.map((entry) => String(entry ?? '').trim())
      : typeof body.to === 'string'
        ? body.to.split(/[,;\s]+/).map((entry) => entry.trim())
        : [];
    const recipients = Array.from(new Set(rawToList.filter(Boolean)));

    if (recipients.length === 0) {
      res.status(400).json({
        ok: false,
        code: 'RECIPIENT_REQUIRED',
        error: 'Ingrese al menos un correo electrónico destinatario.',
      });
      return;
    }
    if (recipients.length > EMAIL_MAX_RECIPIENTS) {
      res.status(400).json({
        ok: false,
        code: 'TOO_MANY_RECIPIENTS',
        error: `Máximo ${EMAIL_MAX_RECIPIENTS} destinatarios por envío.`,
      });
      return;
    }
    const invalidRecipient = recipients.find((addr) => !isValidEmailAddress(addr));
    if (invalidRecipient) {
      res.status(400).json({
        ok: false,
        code: 'INVALID_RECIPIENT',
        error: `El correo ingresado no es válido: ${sanitizeHeaderText(invalidRecipient, 64)}`,
      });
      return;
    }

    const subject = sanitizeHeaderText(
      typeof body.subject === 'string' && body.subject.trim()
        ? body.subject
        : 'Documento generado — SGM API 653',
      180
    );
    const message =
      typeof body.message === 'string' ? body.message.replace(/\0/g, '').trim().slice(0, 8000) : '';
    const moduleTitle = sanitizeHeaderText(
      typeof body.moduleTitle === 'string' ? body.moduleTitle : 'Sistema SGM API 653',
      120
    );

    const rawAttachments = Array.isArray(body.attachments) ? body.attachments : [];
    if (rawAttachments.length > EMAIL_MAX_ATTACHMENTS) {
      res.status(400).json({
        ok: false,
        code: 'TOO_MANY_ATTACHMENTS',
        error: `Máximo ${EMAIL_MAX_ATTACHMENTS} archivos adjuntos por envío.`,
      });
      return;
    }

    const parsedAttachments: Array<{
      filename: string;
      mimeType: string;
      contentBuffer: Buffer;
      contentBase64: string;
    }> = [];
    let totalBytes = 0;

    for (const entry of rawAttachments) {
      if (!entry || typeof entry !== 'object') {
        res.status(400).json({
          ok: false,
          code: 'INVALID_ATTACHMENT',
          error: 'Formato de archivo adjunto inválido.',
        });
        return;
      }
      const att = entry as { filename?: unknown; mimeType?: unknown; contentBase64?: unknown };
      const filename = sanitizeAttachmentName(
        typeof att.filename === 'string' ? att.filename : 'documento.bin'
      );
      const rawMime =
        typeof att.mimeType === 'string' && /^[a-z0-9.+\-]+\/[a-z0-9.+\-]+$/i.test(att.mimeType.trim())
          ? att.mimeType.trim().toLowerCase()
          : 'application/octet-stream';
      const rawBase64 =
        typeof att.contentBase64 === 'string' ? att.contentBase64.replace(/\s+/g, '') : '';
      if (!rawBase64 || !BASE64_RE.test(rawBase64)) {
        res.status(400).json({
          ok: false,
          code: 'INVALID_ATTACHMENT_DATA',
          error: `Contenido inválido en el archivo adjunto: ${filename}`,
        });
        return;
      }
      const contentBuffer = Buffer.from(rawBase64, 'base64');
      if (contentBuffer.length === 0) {
        res.status(400).json({
          ok: false,
          code: 'EMPTY_ATTACHMENT',
          error: `El archivo adjunto está vacío: ${filename}`,
        });
        return;
      }
      totalBytes += contentBuffer.length;
      if (totalBytes > EMAIL_MAX_TOTAL_BYTES) {
        res.status(413).json({
          ok: false,
          code: 'ATTACHMENT_TOO_LARGE',
          error: 'El tamaño total de los adjuntos supera el límite permitido de 15 MB.',
        });
        return;
      }
      parsedAttachments.push({
        filename,
        mimeType: rawMime,
        contentBuffer,
        contentBase64: contentBuffer.toString('base64'),
      });
    }

    const providerCfg = getEmailProviderConfig();
    if (!providerCfg.configured) {
      res.status(503).json({
        ok: false,
        configured: false,
        code: 'EMAIL_NOT_CONFIGURED',
        error:
          'El servidor de correo aún no está configurado. Defina RESEND_API_KEY (o SMTP_HOST, SMTP_USER y SMTP_PASS) en los Secrets del entorno para enviar correos directos.',
      });
      return;
    }

    const htmlBody = buildEmailHtmlBody({
      subject,
      message,
      moduleTitle,
      attachmentNames: parsedAttachments.map((a) => a.filename),
    });
    const textBody = [
      `Módulo: ${moduleTitle}`,
      '',
      message || 'Adjunto se remite el documento generado desde el sistema SGM API 653.',
      ...(parsedAttachments.length
        ? ['', 'Adjuntos:', ...parsedAttachments.map((a) => `- ${a.filename}`)]
        : []),
    ].join('\n');

    try {
      if (providerCfg.provider === 'resend') {
        const resendKey = normalizeResendApiKey(process.env.RESEND_API_KEY || '');
        const resendRes = await fetch('https://api.resend.com/emails', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${resendKey}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            from: providerCfg.fromAddress,
            to: recipients,
            subject,
            text: textBody,
            html: htmlBody,
            attachments: parsedAttachments.map((a) => ({
              filename: a.filename,
              content: a.contentBase64,
            })),
          }),
        });
        const resendBody = (await resendRes.json().catch(() => null)) as {
          id?: string;
          message?: string;
          name?: string;
        } | null;
        if (!resendRes.ok) {
          if (resendRes.status === 401 || resendRes.status === 403) {
            invalidResendKeyHash = hashSecretValue(resendKey);
            console.warn(
              'Resend API key rejected (HTTP %d): falling back to Gmail/SMTP.',
              resendRes.status
            );
            res.status(503).json({
              ok: false,
              configured: false,
              code: 'INVALID_RESEND_KEY',
              error:
                'La clave RESEND_API_KEY configurada en el servidor no es válida. Conecta tu cuenta de Gmail con "Sign in with Google" arriba para enviar de inmediato, o actualiza RESEND_API_KEY en Secrets.',
            });
            return;
          }
          console.warn(
            'Resend API rejected request:',
            resendRes.status,
            resendBody?.message || resendBody?.name
          );
          res.status(502).json({
            ok: false,
            configured: true,
            code: 'PROVIDER_ERROR',
            error:
              resendBody?.message ||
              `El proveedor de correo rechazó el envío (HTTP ${resendRes.status}).`,
          });
          return;
        }
        res.status(200).json({
          ok: true,
          configured: true,
          provider: 'resend',
          messageId: resendBody?.id || '',
          recipients,
          attachmentCount: parsedAttachments.length,
          sentAt: new Date().toISOString(),
        });
        return;
      }

      const smtpHost = (process.env.SMTP_HOST || '').trim();
      const smtpPort = Number(process.env.SMTP_PORT || '587');
      const smtpSecure =
        String(process.env.SMTP_SECURE || '').toLowerCase() === 'true' || smtpPort === 465;
      const smtpUser = (process.env.SMTP_USER || '').trim();
      const smtpPass = (process.env.SMTP_PASS || '').trim();

      const transporter = nodemailer.createTransport({
        host: smtpHost,
        port: Number.isFinite(smtpPort) && smtpPort > 0 && smtpPort < 65536 ? smtpPort : 587,
        secure: smtpSecure,
        auth: {
          user: smtpUser,
          pass: smtpPass,
        },
        connectionTimeout: 15000,
        greetingTimeout: 10000,
        socketTimeout: 25000,
      });

      const info = await transporter.sendMail({
        from: providerCfg.fromAddress,
        to: recipients.join(', '),
        subject,
        text: textBody,
        html: htmlBody,
        attachments: parsedAttachments.map((a) => ({
          filename: a.filename,
          content: a.contentBuffer,
          contentType: a.mimeType,
        })),
      });

      res.status(200).json({
        ok: true,
        configured: true,
        provider: 'smtp',
        messageId: info.messageId || '',
        recipients,
        attachmentCount: parsedAttachments.length,
        sentAt: new Date().toISOString(),
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Error de conexión con el servidor de correo.';
      console.error('Email dispatch failed:', err);
      res.status(502).json({
        ok: false,
        configured: true,
        code: 'SEND_FAILED',
        error: `No se pudo enviar el correo: ${msg}`,
      });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.get('/manifest.webmanifest', (_req: Request, res: Response) => {
      const distManifestPath = path.join(distDir, 'manifest.webmanifest');
      res.setHeader('Content-Type', 'application/manifest+json; charset=utf-8');
      res.setHeader('Cache-Control', 'no-cache');
      if (fs.existsSync(distManifestPath)) {
        res.sendFile(distManifestPath);
        return;
      }
      res.json({
        id: '/',
        name: 'SGM API 653 — Inversora La Experta B.G., C.A.',
        short_name: 'SGM API 653',
        description:
          'Panel macro interactivo API 653 de órdenes programadas, EDT, procedimientos Niveles I–V y documentos PDF para los 8 tanques de Planta Guatire (T-23-01 a T-23-08).',
        theme_color: '#0f172a',
        background_color: '#11161a',
        display: 'standalone',
        display_override: ['standalone', 'minimal-ui'],
        prefer_related_applications: false,
        categories: ['business', 'productivity', 'utilities'],
        orientation: 'any',
        lang: 'es',
        dir: 'ltr',
        start_url: '/',
        scope: '/',
        icons: [
          { src: 'pwa-192x192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
          { src: 'pwa-512x512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
          { src: 'pwa-maskable-512x512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      });
    });

    app.get('/sw.js', (_req: Request, res: Response) => {
      res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
      res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
      res.setHeader('Service-Worker-Allowed', '/');
      res.send(`const DEV_SHELL_CACHE = 'sgm-dev-shell-v1';
self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(DEV_SHELL_CACHE)
      .then((cache) => cache.add(new Request('/', { credentials: 'include' })).catch(() => undefined))
      .then(() => self.skipWaiting())
  );
});
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(
        keys
          .filter((key) => key.startsWith('sgm-dev-shell-') && key !== DEV_SHELL_CACHE)
          .map((key) => caches.delete(key))
      ))
      .then(() => self.clients.claim())
  );
});
self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET' || req.mode !== 'navigate') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (
    url.pathname.startsWith('/api/') ||
    url.pathname.startsWith('/ws/') ||
    url.pathname.startsWith('/@vite/') ||
    url.pathname.startsWith('/@fs/') ||
    url.pathname.startsWith('/src/') ||
    url.pathname.startsWith('/node_modules/')
  ) {
    return;
  }
  event.respondWith(
    fetch(req)
      .then((response) => {
        const contentType = response.headers.get('content-type') || '';
        if (response.ok && response.type === 'basic' && contentType.includes('text/html')) {
          const copy = response.clone();
          caches.open(DEV_SHELL_CACHE).then((cache) => cache.put('/', copy)).catch(() => undefined);
        }
        return response;
      })
      .catch(() => caches.match('/', { ignoreSearch: true }).then((cached) => cached || Response.error()))
  );
});
`);
    });

    app.use((req: Request, res: Response, next) => {
      if (req.method === 'GET' && req.path.startsWith('/assets/')) {
        const lowerPath = req.path.toLowerCase();
        const isStaticAsset =
          lowerPath.endsWith('.pdf') ||
          lowerPath.endsWith('.jpg') ||
          lowerPath.endsWith('.jpeg') ||
          lowerPath.endsWith('.png') ||
          lowerPath.endsWith('.gif') ||
          lowerPath.endsWith('.webp') ||
          lowerPath.endsWith('.svg') ||
          lowerPath.endsWith('.mp4');
        if (isStaticAsset && lowerPath.startsWith('/assets/aistudio/')) {
          const publicDir = path.resolve(process.cwd(), 'public');
          const safeRel = path.posix.normalize(decodeURIComponent(req.path)).replace(/^\/+/, '');
          const candidate = path.resolve(publicDir, safeRel);
          if (!candidate.startsWith(publicDir + path.sep) || !fs.existsSync(candidate)) {
            res.status(404).json({ error: lowerPath.endsWith('.pdf') ? 'PDF_NOT_FOUND' : 'ASSET_NOT_FOUND' });
            return;
          }
        }
      }
      next();
    });

    const { createServer: createViteServer } = await import('vite');
    const hmrEnabled = process.env.DISABLE_HMR !== 'true';
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: hmrEnabled,
        ...(hmrEnabled ? { ws: { server: httpServer } } : {}),
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(
      express.static(distDir, {
        setHeaders(res: Response, filePath: string) {
          const normalized = filePath.replace(/\\/g, '/');
          if (normalized.endsWith('/sw.js') || /\/workbox-[^/]+\.js$/.test(normalized)) {
            res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
            res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
            if (normalized.endsWith('/sw.js')) {
              res.setHeader('Service-Worker-Allowed', '/');
            }
            return;
          }
          if (normalized.endsWith('/manifest.webmanifest')) {
            res.setHeader('Content-Type', 'application/manifest+json; charset=utf-8');
            res.setHeader('Cache-Control', 'no-cache');
            return;
          }
          if (normalized.endsWith('/index.html')) {
            res.setHeader('Cache-Control', 'no-cache');
            return;
          }
          if (normalized.includes('/assets/') && !normalized.includes('/assets/aistudio/')) {
            res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
          }
        },
      })
    );
    app.get('*', (req: Request, res: Response) => {
      const lowerPath = req.path.toLowerCase();
      if (
        lowerPath.startsWith('/assets/') &&
        (lowerPath.endsWith('.pdf') ||
          lowerPath.endsWith('.jpg') ||
          lowerPath.endsWith('.jpeg') ||
          lowerPath.endsWith('.png') ||
          lowerPath.endsWith('.gif') ||
          lowerPath.endsWith('.webp') ||
          lowerPath.endsWith('.svg') ||
          lowerPath.endsWith('.mp4'))
      ) {
        res.status(404).json({ error: lowerPath.endsWith('.pdf') ? 'PDF_NOT_FOUND' : 'ASSET_NOT_FOUND' });
        return;
      }
      res.setHeader('Cache-Control', 'no-cache');
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  httpServer.on('error', (err) => {
    console.error('SGM API 653 HTTP server error:', err);
  });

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
