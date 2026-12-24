import {
  ReactNode,
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import { User, onAuthStateChanged } from 'firebase/auth';
import { auth } from '../firebase';
import {
  ProcuraAccessResolution,
  ProcuraActorIdentity,
  ProcuraMemberRecord,
  resolveProcuraMemberForUser,
  signInProcuraWithGoogle,
  signOutProcuraGoogle,
} from '../utils/firebaseProcuraSync';

export interface ProcuraCloudContextValue {
  authReady: boolean;
  firebaseUser: User | null;
  accessResolution: ProcuraAccessResolution | { status: 'loading' };
  member: ProcuraMemberRecord | null;
  actor: ProcuraActorIdentity | null;
  isAuthorizedOnline: boolean;
  canWriteOnline: boolean;
  isAdminOnline: boolean;
  authBusy: boolean;
  authError: string | null;
  signInWithGoogle: () => Promise<void>;
  signOutGoogle: () => Promise<void>;
  refreshAccess: () => Promise<void>;
}

const ProcuraCloudContext = createContext<ProcuraCloudContextValue | null>(null);

export function ProcuraCloudProvider({ children }: { children: ReactNode }) {
  const [authReady, setAuthReady] = useState(false);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [accessResolution, setAccessResolution] = useState<
    ProcuraAccessResolution | { status: 'loading' }
  >({ status: 'loading' });
  const [authBusy, setAuthBusy] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const evaluateUser = useCallback(async (user: User | null) => {
    if (!user) {
      setAccessResolution({ status: 'signed_out' });
      return;
    }
    setAccessResolution({ status: 'loading' });
    try {
      const resolution = await resolveProcuraMemberForUser(user);
      setAccessResolution(resolution);
      setAuthError(null);
    } catch (err) {
      setAccessResolution({ status: 'signed_out' });
      setAuthError(
        err instanceof Error
          ? err.message
          : 'No se pudo validar tu acceso autorizado en la nube.'
      );
    }
  }, []);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (user) => {
      setFirebaseUser(user);
      setAuthReady(true);
      void evaluateUser(user);
    });
    return unsubscribe;
  }, [evaluateUser]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const handleOnline = () => {
      if (auth.currentUser && accessResolution.status !== 'authorized') {
        void evaluateUser(auth.currentUser);
      }
    };
    window.addEventListener('online', handleOnline);
    return () => window.removeEventListener('online', handleOnline);
  }, [accessResolution.status, evaluateUser]);

  const handleSignInWithGoogle = useCallback(async () => {
    setAuthBusy(true);
    setAuthError(null);
    try {
      await signInProcuraWithGoogle();
    } catch (err) {
      const code = (err as { code?: string })?.code;
      if (code === 'auth/popup-closed-by-user') {
        setAuthError('Inicio de sesión cancelado por el usuario.');
      } else if (code === 'auth/popup-blocked') {
        setAuthError(
          'El navegador bloqueó la ventana emergente de Google. Permite ventanas emergentes e intenta nuevamente.'
        );
      } else if (code === 'auth/unauthorized-domain') {
        const host =
          typeof window !== 'undefined' && window.location.hostname
            ? window.location.hostname
            : 'este dominio';
        setAuthError(
          `El dominio "${host}" no está autorizado en Firebase Authentication. Agrégalo en Authentication → Settings → Authorized domains.`
        );
      } else {
        setAuthError(
          err instanceof Error
            ? err.message
            : 'No se pudo iniciar sesión con Google.'
        );
      }
    } finally {
      setAuthBusy(false);
    }
  }, []);

  const handleSignOutGoogle = useCallback(async () => {
    setAuthBusy(true);
    setAuthError(null);
    try {
      await signOutProcuraGoogle();
    } finally {
      setAuthBusy(false);
    }
  }, []);

  const refreshAccess = useCallback(async () => {
    await evaluateUser(auth.currentUser);
  }, [evaluateUser]);

  const member =
    accessResolution.status === 'authorized'
      ? accessResolution.member
      : accessResolution.status === 'revoked'
        ? accessResolution.member
        : null;

  const isAuthorizedOnline = accessResolution.status === 'authorized';
  const canWriteOnline =
    isAuthorizedOnline &&
    (member?.role === 'admin' || member?.role === 'editor');
  const isAdminOnline = isAuthorizedOnline && member?.role === 'admin';

  const actor = useMemo<ProcuraActorIdentity | null>(() => {
    if (!isAuthorizedOnline || !firebaseUser || !member) return null;
    return {
      uid: firebaseUser.uid,
      name:
        member.fullName ||
        firebaseUser.displayName ||
        firebaseUser.email ||
        'Usuario Procura',
    };
  }, [isAuthorizedOnline, firebaseUser, member]);

  const value = useMemo<ProcuraCloudContextValue>(
    () => ({
      authReady,
      firebaseUser,
      accessResolution,
      member,
      actor,
      isAuthorizedOnline,
      canWriteOnline,
      isAdminOnline,
      authBusy,
      authError,
      signInWithGoogle: handleSignInWithGoogle,
      signOutGoogle: handleSignOutGoogle,
      refreshAccess,
    }),
    [
      authReady,
      firebaseUser,
      accessResolution,
      member,
      actor,
      isAuthorizedOnline,
      canWriteOnline,
      isAdminOnline,
      authBusy,
      authError,
      handleSignInWithGoogle,
      handleSignOutGoogle,
      refreshAccess,
    ]
  );

  return (
    <ProcuraCloudContext.Provider value={value}>
      {children}
    </ProcuraCloudContext.Provider>
  );
}

export function useProcuraCloud(): ProcuraCloudContextValue {
  const ctx = useContext(ProcuraCloudContext);
  if (!ctx) {
    throw new Error('useProcuraCloud must be used inside ProcuraCloudProvider');
  }
  return ctx;
}
