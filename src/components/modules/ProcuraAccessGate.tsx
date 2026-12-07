import { FormEvent, ReactNode, useCallback, useEffect, useState } from 'react';
import {
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  Lock,
  RotateCcw,
  ShieldCheck,
} from 'lucide-react';
import { OfficialLogo } from '../OfficialLogo';
import {
  ModuleAuthMode,
  createLocalSessionToken,
  resolveModuleAuthStatus,
  saveLocalPasscodeVerifier,
  verifyLocalPasscode,
} from '../../utils/moduleAccessGate';

export interface ProcuraAccessGateProps {
  children: ReactNode;
  subtitle?: string;
  accessToken?: string | null;
  onAccessTokenChange?: (token: string | null) => void;
}

export function ProcuraAccessGate({
  children,
  subtitle = 'Control Maestro KPIs, Requisiciones COT, Órdenes de Compra y Proveedores · PD Guatire',
  accessToken: externalAccessToken,
  onAccessTokenChange,
}: ProcuraAccessGateProps) {
  const [internalToken, setInternalToken] = useState<string | null>(null);
  const accessToken =
    externalAccessToken !== undefined ? externalAccessToken : internalToken;

  const setAccessToken = useCallback(
    (next: string | null) => {
      if (onAccessTokenChange) {
        onAccessTokenChange(next);
      }
      if (externalAccessToken === undefined) {
        setInternalToken(next);
      }
    },
    [externalAccessToken, onAccessTokenChange]
  );

  const [authMode, setAuthMode] = useState<ModuleAuthMode>('loading');
  const [resolvedApiBase, setResolvedApiBase] = useState<string>('/api/procura-auth');
  const [pinInput, setPinInput] = useState('');
  const [pinConfirmInput, setPinConfirmInput] = useState('');
  const [showPin, setShowPin] = useState(false);
  const [authSubmitting, setAuthSubmitting] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const loadProcuraAuthStatus = useCallback(async () => {
    setAuthMode('loading');
    setAuthError(null);
    const resolved = await resolveModuleAuthStatus('procura', '/api/procura-auth');
    setResolvedApiBase(resolved.resolvedBasePath);
    setAuthMode(resolved.mode);
  }, []);

  useEffect(() => {
    if (!accessToken) {
      void loadProcuraAuthStatus();
      return;
    }

    if (accessToken.startsWith('local_')) {
      return;
    }

    let active = true;
    fetch(`${resolvedApiBase}/session`, {
      method: 'GET',
      credentials: 'include',
      cache: 'no-store',
      headers: {
        Accept: 'application/json',
        Authorization: `Bearer ${accessToken}`,
      },
    })
      .then((res) => {
        const ct = (res.headers.get('content-type') || '').toLowerCase();
        if (active && ct.includes('application/json') && res.status === 401) {
          setAccessToken(null);
          void loadProcuraAuthStatus();
        }
      })
      .catch(() => {
        // Keep current in-memory session if temporarily offline
      });

    return () => {
      active = false;
    };
  }, [accessToken, resolvedApiBase, loadProcuraAuthStatus, setAccessToken]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const trimmed = pinInput.trim();
    if (!trimmed) {
      setAuthError('Ingresa la clave de acceso.');
      return;
    }

    const isClaimMode = authMode === 'needs_claim' || authMode === 'local_needs_claim';
    if (isClaimMode) {
      if (trimmed.length < 4) {
        setAuthError('La clave debe tener al menos 4 caracteres.');
        return;
      }
      if (!pinConfirmInput.trim() || pinConfirmInput.trim() !== trimmed) {
        setAuthError('Las claves ingresadas no coinciden.');
        return;
      }
    }

    setAuthSubmitting(true);
    setAuthError(null);

    try {
      if (authMode === 'local_needs_claim') {
        await saveLocalPasscodeVerifier('procura', trimmed);
        setAccessToken(createLocalSessionToken('procura'));
        setPinInput('');
        setPinConfirmInput('');
        setShowPin(false);
        setAuthError(null);
        return;
      }

      if (authMode === 'local_claimed') {
        const validLocal = await verifyLocalPasscode('procura', trimmed);
        if (!validLocal) {
          setAuthError('Clave incorrecta. Verifica e intenta nuevamente.');
          return;
        }
        setAccessToken(createLocalSessionToken('procura'));
        setPinInput('');
        setPinConfirmInput('');
        setShowPin(false);
        setAuthError(null);
        return;
      }

      const endpoint =
        authMode === 'needs_claim'
          ? `${resolvedApiBase}/claim`
          : `${resolvedApiBase}/verify`;

      const res = await fetch(endpoint, {
        method: 'POST',
        credentials: 'include',
        cache: 'no-store',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ passcode: trimmed }),
      });

      const contentType = (res.headers.get('content-type') || '').toLowerCase();
      if (!contentType.includes('application/json')) {
        const validLocal = await verifyLocalPasscode('procura', trimmed);
        if (validLocal) {
          setAccessToken(createLocalSessionToken('procura'));
          setPinInput('');
          setPinConfirmInput('');
          setShowPin(false);
          setAuthError(null);
          return;
        }
        const resolved = await resolveModuleAuthStatus('procura', '/api/procura-auth');
        setAuthMode(resolved.mode);
        setAuthError('Conexión con servidor no disponible. Usa verificación local.');
        return;
      }

      const data = (await res.json()) as {
        ok?: boolean;
        token?: string;
        error?: string;
      };

      if (!res.ok || !data.ok || !data.token) {
        if (res.status === 409 && authMode === 'needs_claim') {
          setAuthMode('configured_claimed');
          setAuthError('La clave ya fue registrada previamente. Ingrésala para desbloquear.');
        } else {
          setAuthError(data.error || 'Clave incorrecta. Verifica e intenta nuevamente.');
        }
        return;
      }

      void saveLocalPasscodeVerifier('procura', trimmed);
      setAccessToken(data.token);
      setPinInput('');
      setPinConfirmInput('');
      setShowPin(false);
      setAuthError(null);
    } catch {
      const validLocal = await verifyLocalPasscode('procura', trimmed);
      if (validLocal) {
        setAccessToken(createLocalSessionToken('procura'));
        setPinInput('');
        setPinConfirmInput('');
        setShowPin(false);
        setAuthError(null);
        return;
      }
      const resolved = await resolveModuleAuthStatus('procura', '/api/procura-auth');
      setAuthMode(resolved.mode);
      setAuthError('Sin conexión al servidor. Puedes continuar en modo local.');
    } finally {
      setAuthSubmitting(false);
    }
  };

  if (accessToken) {
    return <>{children}</>;
  }

  return (
    <div className="mx-auto flex min-h-[500px] max-w-md items-center justify-center py-6">
      <div className="w-full rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="mb-5 flex flex-col items-center text-center">
          <OfficialLogo className="mb-3 h-10 w-auto" heightPx={38} />
          <div className="mb-2 flex h-11 w-11 items-center justify-center rounded-full border border-sky-200 bg-sky-50 text-sky-800">
            <Lock className="h-5 w-5" />
          </div>
          <h2 className="text-base font-bold text-slate-900">
            Acceso Protegido · Procura y Logística
          </h2>
          <p className="mt-1 text-xs text-slate-600">{subtitle}</p>
        </div>

        {authMode === 'loading' ? (
          <div className="flex flex-col items-center gap-2 py-6 text-xs text-slate-600">
            <Loader2 className="h-5 w-5 animate-spin text-sky-700" />
            <span>Verificando estado de seguridad...</span>
          </div>
        ) : (
          <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
            {authMode === 'needs_claim' && (
              <div className="rounded-lg border border-sky-200 bg-sky-50 p-3 text-[11px] leading-relaxed text-sky-950">
                <p className="font-bold">Configuración inicial de clave (1 sola vez)</p>
                <p className="mt-0.5 text-sky-900">
                  Registra la clave de acceso del módulo de Procura (también puedes definir{' '}
                  <code className="font-mono font-semibold">PROCURA_ACCESS_PASSCODE</code> en
                  Secrets). Se almacenará cifrada en el servidor y en este dispositivo.
                </p>
              </div>
            )}

            {authMode === 'local_needs_claim' && (
              <div className="rounded-lg border border-sky-200 bg-sky-50 p-3 text-[11px] leading-relaxed text-sky-950">
                <div className="flex items-start justify-between gap-2">
                  <p className="font-bold">Modo autónomo / PWA (sin servidor)</p>
                  <button
                    type="button"
                    onClick={() => void loadProcuraAuthStatus()}
                    className="inline-flex shrink-0 items-center gap-1 rounded border border-sky-300 bg-white px-2 py-0.5 text-[10px] font-semibold text-sky-900 hover:bg-sky-100"
                  >
                    <RotateCcw className="h-3 w-3" />
                    <span>Reintentar servidor</span>
                  </button>
                </div>
                <p className="mt-1 text-sky-900">
                  Define la clave de acceso para este dispositivo (se cifra con PBKDF2-SHA256 en tu
                  navegador para operar offline o en app instalada).
                </p>
              </div>
            )}

            {authMode === 'local_claimed' && (
              <div className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-[11px] text-slate-700">
                <span>Verificación local segura activa (modo sin conexión).</span>
                <button
                  type="button"
                  onClick={() => void loadProcuraAuthStatus()}
                  className="inline-flex shrink-0 items-center gap-1 rounded border border-slate-300 bg-white px-2 py-0.5 text-[10px] font-semibold text-slate-800 hover:bg-slate-100"
                >
                  <RotateCcw className="h-3 w-3" />
                  <span>Servidor</span>
                </button>
              </div>
            )}

            <div>
              <label
                htmlFor="procura-access-pin"
                className="mb-1.5 block text-xs font-semibold text-slate-700"
              >
                {authMode === 'needs_claim' || authMode === 'local_needs_claim'
                  ? 'Definir clave de acceso de Procura'
                  : 'Ingresa la clave de acceso'}
              </label>
              <div className="relative">
                <KeyRound className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  id="procura-access-pin"
                  type={showPin ? 'text' : 'password'}
                  inputMode="numeric"
                  autoComplete="off"
                  autoFocus
                  value={pinInput}
                  onChange={(e) => {
                    setPinInput(e.target.value);
                    if (authError) setAuthError(null);
                  }}
                  placeholder="Ingresa la clave numérica..."
                  className="w-full rounded-md border border-slate-300 bg-white py-2 pr-10 pl-9 font-mono text-sm font-semibold tracking-wider text-slate-900 focus:border-sky-700 focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => setShowPin((s) => !s)}
                  aria-label={showPin ? 'Ocultar clave' : 'Mostrar clave'}
                  className="absolute top-1/2 right-2.5 -translate-y-1/2 rounded p-1 text-slate-400 hover:text-slate-700"
                >
                  {showPin ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            {(authMode === 'needs_claim' || authMode === 'local_needs_claim') && (
              <div>
                <label
                  htmlFor="procura-access-pin-confirm"
                  className="mb-1.5 block text-xs font-semibold text-slate-700"
                >
                  Confirmar clave de acceso
                </label>
                <input
                  id="procura-access-pin-confirm"
                  type={showPin ? 'text' : 'password'}
                  inputMode="numeric"
                  autoComplete="off"
                  value={pinConfirmInput}
                  onChange={(e) => {
                    setPinConfirmInput(e.target.value);
                    if (authError) setAuthError(null);
                  }}
                  placeholder="Repite la clave..."
                  className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 font-mono text-sm font-semibold tracking-wider text-slate-900 focus:border-sky-700 focus:outline-none"
                />
              </div>
            )}

            {authError && (
              <div
                role="alert"
                className="rounded-md border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-800"
              >
                {authError}
              </div>
            )}

            <button
              type="submit"
              disabled={authSubmitting}
              className="inline-flex w-full items-center justify-center gap-2 rounded-md bg-sky-700 px-4 py-2.5 text-xs font-bold text-white transition-colors hover:bg-sky-800 disabled:opacity-60"
            >
              {authSubmitting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>Verificando...</span>
                </>
              ) : (
                <>
                  <ShieldCheck className="h-4 w-4" />
                  <span>
                    {authMode === 'needs_claim' || authMode === 'local_needs_claim'
                      ? 'Guardar clave y abrir Procura'
                      : 'Desbloquear Procura'}
                  </span>
                </>
              )}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
