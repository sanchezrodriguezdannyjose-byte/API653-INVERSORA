import { FormEvent, ReactNode, useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  Cloud,
  Eye,
  EyeOff,
  Globe2,
  KeyRound,
  Loader2,
  Lock,
  LogOut,
  RefreshCw,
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
import { useProcuraCloud } from '../../context/ProcuraCloudContext';
import { BOOTSTRAP_ADMIN_EMAIL } from '../../utils/firebaseProcuraSync';
import { ProcuraErrorBoundary } from './ProcuraErrorBoundary';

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
  const {
    authReady,
    firebaseUser,
    accessResolution,
    isAuthorizedOnline,
    authBusy,
    authError: cloudAuthError,
    signInWithGoogle,
    signOutGoogle,
    refreshAccess,
  } = useProcuraCloud();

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

  const [loginTab, setLoginTab] = useState<'cloud' | 'pin'>('cloud');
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

  const handleSubmitPin = async (e: FormEvent) => {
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

  if (isAuthorizedOnline || accessToken) {
    return <ProcuraErrorBoundary>{children}</ProcuraErrorBoundary>;
  }

  return (
    <div className="mx-auto flex min-h-[540px] max-w-lg items-center justify-center py-6">
      <div className="w-full rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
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

        {/* Access Mode Tabs */}
        <div className="mb-4 grid grid-cols-2 gap-2 rounded-xl bg-slate-100 p-1">
          <button
            type="button"
            onClick={() => setLoginTab('cloud')}
            className={`inline-flex items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-xs font-bold transition-colors ${
              loginTab === 'cloud'
                ? 'bg-white text-sky-900 shadow-2xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Globe2 className="h-3.5 w-3.5" />
            <span>En Línea Mundial</span>
          </button>
          <button
            type="button"
            onClick={() => setLoginTab('pin')}
            className={`inline-flex items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-xs font-bold transition-colors ${
              loginTab === 'pin'
                ? 'bg-white text-slate-900 shadow-2xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <KeyRound className="h-3.5 w-3.5" />
            <span>Clave Local (PIN)</span>
          </button>
        </div>

        {loginTab === 'cloud' ? (
          <div className="space-y-4">
            <div className="rounded-xl border border-sky-200 bg-sky-50 p-3.5 text-xs text-sky-950">
              <div className="flex items-center gap-2 font-extrabold">
                <Cloud className="h-4 w-4 text-sky-700" />
                <span>Sincronización Global en Tiempo Real</span>
              </div>
              <p className="mt-1 text-[11px] leading-relaxed text-sky-900">
                Inicia sesión con tu cuenta Google autorizada para ingresar datos, emitir órdenes y ver las actualizaciones al instante desde cualquier dispositivo del mundo.
              </p>
            </div>

            {!authReady || accessResolution.status === 'loading' ? (
              <div className="flex flex-col items-center gap-2 py-6 text-xs text-slate-600">
                <Loader2 className="h-5 w-5 animate-spin text-sky-700" />
                <span>Verificando cuenta autorizada en la nube...</span>
              </div>
            ) : accessResolution.status === 'signed_out' ? (
              <button
                type="button"
                disabled={authBusy}
                onClick={() => void signInWithGoogle()}
                className="inline-flex w-full items-center justify-center gap-2.5 rounded-lg bg-sky-700 px-4 py-3 text-xs font-extrabold text-white shadow-xs transition-colors hover:bg-sky-800 disabled:opacity-60"
              >
                {authBusy ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span>Conectando con Google...</span>
                  </>
                ) : (
                  <>
                    <Globe2 className="h-4 w-4" />
                    <span>Iniciar Sesión con Google Autorizado</span>
                  </>
                )}
              </button>
            ) : (
              <div className="space-y-3 rounded-xl border border-amber-200 bg-amber-50 p-4 text-xs text-amber-950">
                <div className="flex items-start gap-2.5">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
                  <div className="min-w-0 flex-1">
                    <div className="font-extrabold">
                      {accessResolution.status === 'revoked'
                        ? 'Acceso suspendido por el administrador'
                        : accessResolution.status === 'unverified_email'
                          ? 'Correo no verificado'
                          : 'Usuario aún no autorizado'}
                    </div>
                    <p className="mt-1 text-[11px] leading-relaxed text-amber-900">
                      Sesión actual:{' '}
                      <span className="font-mono font-bold">
                        {firebaseUser?.email || 'Sin correo'}
                      </span>
                      . Solicita al Administrador (
                      <span className="font-semibold">{BOOTSTRAP_ADMIN_EMAIL}</span>) que agregue este correo en{' '}
                      <strong>Usuarios Autorizados</strong> dentro de Procura.
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={authBusy}
                    onClick={() => void refreshAccess()}
                    className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-md border border-amber-300 bg-white px-3 py-2 text-[11px] font-bold text-amber-950 hover:bg-amber-100"
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                    <span>Verificar de nuevo</span>
                  </button>
                  <button
                    type="button"
                    disabled={authBusy}
                    onClick={() => void signOutGoogle()}
                    className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-md bg-slate-800 px-3 py-2 text-[11px] font-bold text-white hover:bg-slate-900"
                  >
                    <LogOut className="h-3.5 w-3.5" />
                    <span>Cambiar cuenta</span>
                  </button>
                </div>
              </div>
            )}

            {cloudAuthError && (
              <div
                role="alert"
                className="rounded-md border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-800"
              >
                {cloudAuthError}
              </div>
            )}
          </div>
        ) : authMode === 'loading' ? (
          <div className="flex flex-col items-center gap-2 py-6 text-xs text-slate-600">
            <Loader2 className="h-5 w-5 animate-spin text-sky-700" />
            <span>Verificando estado de seguridad...</span>
          </div>
        ) : (
          <form onSubmit={(e) => void handleSubmitPin(e)} className="space-y-4">
            <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-[11px] leading-relaxed text-amber-950">
              <p className="font-bold">Acceso de Contingencia Local (sin sincronización global)</p>
              <p className="mt-0.5 text-amber-900">
                La clave PIN opera únicamente en este dispositivo. Para publicar y ver cambios en línea en todo el mundo, usa la pestaña <strong>En Línea Mundial</strong>.
              </p>
            </div>

            {authMode === 'local_needs_claim' && (
              <div className="rounded-lg border border-sky-200 bg-sky-50 p-3 text-[11px] leading-relaxed text-sky-950">
                <div className="flex items-start justify-between gap-2">
                  <p className="font-bold">Modo autónomo / PWA</p>
                  <button
                    type="button"
                    onClick={() => void loadProcuraAuthStatus()}
                    className="inline-flex shrink-0 items-center gap-1 rounded border border-sky-300 bg-white px-2 py-0.5 text-[10px] font-semibold text-sky-900 hover:bg-sky-100"
                  >
                    <RotateCcw className="h-3 w-3" />
                    <span>Reintentar servidor</span>
                  </button>
                </div>
              </div>
            )}

            <div>
              <label
                htmlFor="procura-access-pin"
                className="mb-1.5 block text-xs font-semibold text-slate-700"
              >
                {authMode === 'needs_claim' || authMode === 'local_needs_claim'
                  ? 'Definir clave local de Procura'
                  : 'Ingresa la clave corporativa'}
              </label>
              <div className="relative">
                <KeyRound className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  id="procura-access-pin"
                  type={showPin ? 'text' : 'password'}
                  inputMode="numeric"
                  autoComplete="off"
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
              className="inline-flex w-full items-center justify-center gap-2 rounded-md bg-slate-800 px-4 py-2.5 text-xs font-bold text-white transition-colors hover:bg-slate-900 disabled:opacity-60"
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
                      : 'Desbloquear en modo local'}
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
