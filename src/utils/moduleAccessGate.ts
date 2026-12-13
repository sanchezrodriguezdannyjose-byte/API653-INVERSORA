export type ModuleAuthScope = 'testigos' | 'budget' | 'procura' | 'reportes' | 'optimizer';

export type ModuleAuthMode =
  | 'loading'
  | 'needs_claim'
  | 'configured_env'
  | 'configured_claimed'
  | 'local_claimed'
  | 'local_needs_claim';

interface StoredLocalVerifier {
  v: 1;
  algo: 'pbkdf2-sha256' | 'sha256-iter';
  iter: number;
  saltHex: string;
  hashHex: string;
  updatedAt: string;
}

const LOCAL_GATE_STORAGE_PREFIX = 'sgm_api653_module_gate_v1_';
const PBKDF2_ITERATIONS = 100000;
const FALLBACK_ITERATIONS = 4096;

function getStorageKey(scope: ModuleAuthScope): string {
  return `${LOCAL_GATE_STORAGE_PREFIX}${scope}`;
}

function bytesToHex(bytes: Uint8Array): string {
  let out = '';
  for (let i = 0; i < bytes.length; i += 1) {
    out += bytes[i].toString(16).padStart(2, '0');
  }
  return out;
}

function randomSaltHex(byteLength = 16): string {
  const bytes = new Uint8Array(byteLength);
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i += 1) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  return bytesToHex(bytes);
}

function constantTimeEqualHex(a: string, b: string): boolean {
  if (a.length !== b.length || a.length === 0) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

// Compact pure-JS SHA-256 fallback only used when WebCrypto SubtleCrypto is unavailable (e.g. non-HTTPS LAN)
function sha256FallbackBytes(inputBytes: Uint8Array): Uint8Array<ArrayBuffer> {
  const K = new Uint32Array([
    0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
    0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
    0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
    0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
    0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
    0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
    0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
    0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
  ]);
  const H = new Uint32Array([
    0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19,
  ]);

  const bitLen = inputBytes.length * 8;
  const paddedLen = Math.ceil((inputBytes.length + 9) / 64) * 64;
  const padded = new Uint8Array(paddedLen);
  padded.set(inputBytes);
  padded[inputBytes.length] = 0x80;
  const view = new DataView(padded.buffer);
  view.setUint32(paddedLen - 8, Math.floor(bitLen / 0x100000000), false);
  view.setUint32(paddedLen - 4, bitLen >>> 0, false);

  const W = new Uint32Array(64);
  const rotr = (x: number, n: number) => (x >>> n) | (x << (32 - n));

  for (let offset = 0; offset < paddedLen; offset += 64) {
    for (let i = 0; i < 16; i += 1) {
      W[i] = view.getUint32(offset + i * 4, false);
    }
    for (let i = 16; i < 64; i += 1) {
      const s0 = rotr(W[i - 15], 7) ^ rotr(W[i - 15], 18) ^ (W[i - 15] >>> 3);
      const s1 = rotr(W[i - 2], 17) ^ rotr(W[i - 2], 19) ^ (W[i - 2] >>> 10);
      W[i] = (W[i - 16] + s0 + W[i - 7] + s1) >>> 0;
    }

    let [a, b, c, d, e, f, g, h] = H;
    for (let i = 0; i < 64; i += 1) {
      const S1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
      const ch = (e & f) ^ (~e & g);
      const temp1 = (h + S1 + ch + K[i] + W[i]) >>> 0;
      const S0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const temp2 = (S0 + maj) >>> 0;

      h = g;
      g = f;
      f = e;
      e = (d + temp1) >>> 0;
      d = c;
      c = b;
      b = a;
      a = (temp1 + temp2) >>> 0;
    }

    H[0] = (H[0] + a) >>> 0;
    H[1] = (H[1] + b) >>> 0;
    H[2] = (H[2] + c) >>> 0;
    H[3] = (H[3] + d) >>> 0;
    H[4] = (H[4] + e) >>> 0;
    H[5] = (H[5] + f) >>> 0;
    H[6] = (H[6] + g) >>> 0;
    H[7] = (H[7] + h) >>> 0;
  }

  const digest = new Uint8Array(32);
  const outView = new DataView(digest.buffer);
  for (let i = 0; i < 8; i += 1) {
    outView.setUint32(i * 4, H[i], false);
  }
  return digest;
}

async function deriveVerifierHash(
  passcode: string,
  saltHex: string,
  algo: 'pbkdf2-sha256' | 'sha256-iter',
  iterations: number
): Promise<string> {
  const encoder = new TextEncoder();
  if (
    algo === 'pbkdf2-sha256' &&
    typeof crypto !== 'undefined' &&
    crypto.subtle &&
    typeof crypto.subtle.importKey === 'function'
  ) {
    const keyMaterial = await crypto.subtle.importKey(
      'raw',
      encoder.encode(passcode),
      { name: 'PBKDF2' },
      false,
      ['deriveBits']
    );
    const derivedBits = await crypto.subtle.deriveBits(
      {
        name: 'PBKDF2',
        salt: encoder.encode(saltHex),
        iterations,
        hash: 'SHA-256',
      },
      keyMaterial,
      256
    );
    return bytesToHex(new Uint8Array(derivedBits));
  }

  let acc = encoder.encode(`${saltHex}:${passcode}`);
  for (let i = 0; i < iterations; i += 1) {
    const stepInput = new Uint8Array(acc.length + saltHex.length + 1);
    stepInput.set(acc, 0);
    stepInput.set(encoder.encode(`:${saltHex}`), acc.length);
    acc = sha256FallbackBytes(stepInput);
  }
  return bytesToHex(acc);
}

export function loadLocalVerifier(scope: ModuleAuthScope): StoredLocalVerifier | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(getStorageKey(scope));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<StoredLocalVerifier>;
    if (
      parsed &&
      parsed.v === 1 &&
      (parsed.algo === 'pbkdf2-sha256' || parsed.algo === 'sha256-iter') &&
      typeof parsed.iter === 'number' &&
      parsed.iter >= 1000 &&
      typeof parsed.saltHex === 'string' &&
      parsed.saltHex.length >= 16 &&
      typeof parsed.hashHex === 'string' &&
      parsed.hashHex.length === 64
    ) {
      return parsed as StoredLocalVerifier;
    }
    return null;
  } catch {
    return null;
  }
}

export async function saveLocalPasscodeVerifier(
  scope: ModuleAuthScope,
  passcode: string
): Promise<void> {
  if (typeof window === 'undefined') return;
  const trimmed = passcode.trim();
  if (!trimmed) return;

  const canWebCrypto =
    typeof crypto !== 'undefined' &&
    Boolean(crypto.subtle) &&
    typeof crypto.subtle.importKey === 'function';
  const algo: StoredLocalVerifier['algo'] = canWebCrypto ? 'pbkdf2-sha256' : 'sha256-iter';
  const iter = canWebCrypto ? PBKDF2_ITERATIONS : FALLBACK_ITERATIONS;
  const saltHex = randomSaltHex(16);

  try {
    const hashHex = await deriveVerifierHash(trimmed, saltHex, algo, iter);
    const record: StoredLocalVerifier = {
      v: 1,
      algo,
      iter,
      saltHex,
      hashHex,
      updatedAt: new Date().toISOString(),
    };
    window.localStorage.setItem(getStorageKey(scope), JSON.stringify(record));
  } catch {
    // Ignore localStorage quota restrictions
  }
}

export async function verifyLocalPasscode(
  scope: ModuleAuthScope,
  candidate: string
): Promise<boolean> {
  const stored = loadLocalVerifier(scope);
  if (!stored) return false;
  const trimmed = candidate.trim();
  if (!trimmed) return false;
  try {
    const derived = await deriveVerifierHash(
      trimmed,
      stored.saltHex,
      stored.algo,
      stored.iter
    );
    return constantTimeEqualHex(derived, stored.hashHex);
  } catch {
    return false;
  }
}

export function createLocalSessionToken(scope: ModuleAuthScope): string {
  return `local_${scope}_${randomSaltHex(12)}`;
}

async function fetchStatusOnce(
  url: string,
  timeoutMs: number
): Promise<'needs_claim' | 'configured_env' | 'configured_claimed' | null> {
  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer =
    controller && typeof window !== 'undefined'
      ? window.setTimeout(() => controller.abort(), timeoutMs)
      : undefined;

  try {
    const res = await fetch(url, {
      method: 'GET',
      credentials: 'include',
      cache: 'no-store',
      headers: {
        Accept: 'application/json',
        'Cache-Control': 'no-cache',
      },
      signal: controller?.signal,
    });
    const contentType = (res.headers.get('content-type') || '').toLowerCase();
    if (!res.ok || !contentType.includes('application/json')) {
      return null;
    }
    const data = (await res.json()) as {
      ok?: boolean;
      mode?: 'needs_claim' | 'configured_env' | 'configured_claimed';
    };
    if (
      data.ok &&
      (data.mode === 'needs_claim' ||
        data.mode === 'configured_env' ||
        data.mode === 'configured_claimed')
    ) {
      return data.mode;
    }
    return null;
  } catch {
    return null;
  } finally {
    if (timer !== undefined) {
      window.clearTimeout(timer);
    }
  }
}

export async function resolveModuleAuthStatus(
  scope: ModuleAuthScope,
  apiBasePath: string
): Promise<{ mode: ModuleAuthMode; serverReachable: boolean; resolvedBasePath: string }> {
  const cleanApi = apiBasePath.startsWith('/') ? apiBasePath : `/${apiBasePath}`;
  const baseUrl = (import.meta.env.BASE_URL || '/').replace(/\/$/, '');
  const candidateUrls = Array.from(
    new Set([
      `${cleanApi}/status`,
      ...(baseUrl ? [`${baseUrl}${cleanApi}/status`] : []),
    ])
  );

  // Skip pointless wait if browser explicitly reports offline
  const isBrowserOffline =
    typeof navigator !== 'undefined' && navigator.onLine === false;

  if (!isBrowserOffline) {
    for (const url of candidateUrls) {
      const mode = await fetchStatusOnce(url, 3800);
      if (mode) {
        return {
          mode,
          serverReachable: true,
          resolvedBasePath: url.replace(/\/status$/, ''),
        };
      }
    }

    // Brief retry in case Cloud Run container or proxy cookie session just woke up
    await new Promise((resolve) => window.setTimeout(resolve, 650));
    const retryMode = await fetchStatusOnce(candidateUrls[0], 4000);
    if (retryMode) {
      return {
        mode: retryMode,
        serverReachable: true,
        resolvedBasePath: cleanApi,
      };
    }
  }

  const hasLocalVerifier = Boolean(loadLocalVerifier(scope));
  return {
    mode: hasLocalVerifier ? 'local_claimed' : 'local_needs_claim',
    serverReachable: false,
    resolvedBasePath: cleanApi,
  };
}
