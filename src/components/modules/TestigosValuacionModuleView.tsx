import { Dispatch, DragEvent, FormEvent, SetStateAction, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Camera,
  Check,
  ChevronDown,
  Eraser,
  Eye,
  EyeOff,
  FileDown,
  ImagePlus,
  KeyRound,
  Loader2,
  Lock,
  PenTool,
  Plus,
  Printer,
  RotateCcw,
  Search,
  Share2,
  ShieldCheck,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import { OfficialLogo } from '../OfficialLogo';
import type { DigitalSignatureRecord } from '../../data/cierreT2307Data';
import {
  ControlledSignatureItem,
  ControlledSignatureStrip,
} from '../ControlledDocHeader';
import { SignatureModalTarget, SignaturePadModal } from '../SignaturePadModal';
import {
  RemoteSignShareModal,
  RemoteSignShareTarget,
  RemoteSignaturesBar,
} from '../RemoteSignShareModal';
import {
  RemoteSignatureDocRecord,
  clearRemoteSignSlotFromUrl,
  readRemoteSignDeepLink,
  remoteDocToDigitalSignature,
  sanitizeRemoteKey,
  useRemoteDocumentSignatures,
} from '../../utils/remoteSignatureSync';
import {
  DEFAULT_CONTRATISTA_LOGO_DATA_URL,
  LUGAR_PRESETS,
  PARTIDAS_CATALOGO_PDVSA,
  PARTIDA_BY_CODE,
  TESTIGO_LOGO_CONTRATISTA_KEY,
  TESTIGO_LOGO_CONTRATISTA_SCALE_KEY,
  TESTIGO_LOGO_PDVSA_KEY,
  TESTIGO_LOGO_PDVSA_SCALE_KEY,
  TESTIGO_LOGO_SCALE_MAX,
  TESTIGO_LOGO_SCALE_MIN,
  TestigoSheetPage,
  TestigoValuacionFormState,
  UploadedPhotoSlot,
  buildDefaultPdvsaLogoSvgString,
  buildConciseFieldsForPartida,
  buildTestigoMultiPageFilename,
  clampLogoScale,
  countTestigoPagePhotos,
  createFollowUpTestigoPage,
  createInitialTestigoPage,
  formatDateDdMmYy,
  formatDateDdMmYyyy,
  isTestigoPageComplete,
  loadTestigoPagesFromDb,
  normalizeImageFileToSlot,
  saveTestigoPagesToDb,
} from '../../utils/testigosValuacionData';
import {
  buildTestigoValuacionDocxBlob,
  buildTestigoValuacionPdfBlob,
} from '../../utils/testigosValuacionDocx';
import {
  ALL_COMPUTOS_METRICOS_ITEMS,
  COMPUTOS_METRICOS_CHAPTERS,
} from '../../data/computosMetricosData';
import {
  NEW_PARTIDA_YELLOW_BADGE,
  NEW_PARTIDA_YELLOW_ROW,
  useLivePartidasCatalog,
} from '../../utils/livePartidasCatalog';
import type { GtecTestigoLaunchTarget } from '../../context/SgmWorkspaceContext';

import {
  ModuleAuthMode,
  createLocalSessionToken,
  resolveModuleAuthStatus,
  saveLocalPasscodeVerifier,
  verifyLocalPasscode,
} from '../../utils/moduleAccessGate';

type PhotoSlotKey = 'antes' | 'durante' | 'despues';

const PHOTO_SLOT_LABELS: Record<PhotoSlotKey, string> = {
  antes: 'Foto 1: ANTES',
  durante: 'Foto 2: DURANTE',
  despues: 'Foto 3: DESPUÉS',
};

function loadStoredLogo(key: string): string | null {
  if (typeof window === 'undefined') return null;
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function saveStoredLogo(key: string, value: string | null): void {
  if (typeof window === 'undefined') return;
  try {
    if (value) {
      window.localStorage.setItem(key, value);
    } else {
      window.localStorage.removeItem(key);
    }
  } catch {
    // Ignore storage quota restrictions
  }
}

function triggerBlobDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
}

export function TestigosValuacionModuleView({
  initialPartidaTarget,
  onConsumePartidaTarget,
}: {
  initialPartidaTarget?: GtecTestigoLaunchTarget | null;
  onConsumePartidaTarget?: () => void;
} = {}) {
  const [pages, setPages] = useState<TestigoSheetPage[]>(() => [
    createInitialTestigoPage(),
  ]);
  const [activePageIndex, setActivePageIndex] = useState(0);
  const hydratedPagesRef = useRef(false);
  const suppressAutoAppendForIdRef = useRef<Set<string>>(new Set());

  const safeActiveIndex = Math.min(activePageIndex, Math.max(0, pages.length - 1));
  const activePage = pages[safeActiveIndex] ?? pages[0];
  const form = activePage.form;
  const photos = activePage.photos;
  const signatures = activePage.signatures;

  const setForm: Dispatch<SetStateAction<TestigoValuacionFormState>> = useCallback(
    (updater) => {
      setPages((prev) =>
        prev.map((page, idx) => {
          if (idx !== safeActiveIndex) return page;
          const nextForm =
            typeof updater === 'function' ? updater(page.form) : updater;
          return { ...page, form: nextForm };
        })
      );
    },
    [safeActiveIndex]
  );

  const setPhotos: Dispatch<
    SetStateAction<Record<PhotoSlotKey, UploadedPhotoSlot | null>>
  > = useCallback(
    (updater) => {
      setPages((prev) =>
        prev.map((page, idx) => {
          if (idx !== safeActiveIndex) return page;
          const nextPhotos =
            typeof updater === 'function' ? updater(page.photos) : updater;
          return { ...page, photos: nextPhotos };
        })
      );
    },
    [safeActiveIndex]
  );

  const setSignatures: Dispatch<
    SetStateAction<{
      contratista?: DigitalSignatureRecord;
      pdvsa?: DigitalSignatureRecord;
    }>
  > = useCallback(
    (updater) => {
      setPages((prev) =>
        prev.map((page, idx) => {
          if (idx !== safeActiveIndex) return page;
          const nextSignatures =
            typeof updater === 'function' ? updater(page.signatures) : updater;
          return { ...page, signatures: nextSignatures };
        })
      );
    },
    [safeActiveIndex]
  );

  // Hydrate multi-page dossier from IndexedDB on mount
  useEffect(() => {
    let cancelled = false;
    void loadTestigoPagesFromDb().then((saved) => {
      if (cancelled) return;
      if (saved && saved.length > 0) {
        setPages(saved);
        setActivePageIndex(saved.length - 1);
      }
      hydratedPagesRef.current = true;
    });
    return () => {
      cancelled = true;
    };
  }, []);

  // Persist multi-page dossier to IndexedDB whenever pages change
  useEffect(() => {
    if (!hydratedPagesRef.current) return;
    void saveTestigoPagesToDb(pages);
  }, [pages]);

  const [customContratistaLogo, setCustomContratistaLogo] = useState<string | null>(() =>
    loadStoredLogo(TESTIGO_LOGO_CONTRATISTA_KEY)
  );
  const [customPdvsaLogo, setCustomPdvsaLogo] = useState<string | null>(() =>
    loadStoredLogo(TESTIGO_LOGO_PDVSA_KEY)
  );
  const [contratistaLogoScale, setContratistaLogoScale] = useState<number>(() =>
    clampLogoScale(loadStoredLogo(TESTIGO_LOGO_CONTRATISTA_SCALE_KEY))
  );
  const [pdvsaLogoScale, setPdvsaLogoScale] = useState<number>(() =>
    clampLogoScale(loadStoredLogo(TESTIGO_LOGO_PDVSA_SCALE_KEY))
  );

  const updateLogoScale = (target: 'contratista' | 'pdvsa', nextRaw: number) => {
    const clamped = clampLogoScale(nextRaw);
    if (target === 'contratista') {
      setContratistaLogoScale(clamped);
      saveStoredLogo(TESTIGO_LOGO_CONTRATISTA_SCALE_KEY, String(clamped));
    } else {
      setPdvsaLogoScale(clamped);
      saveStoredLogo(TESTIGO_LOGO_PDVSA_SCALE_KEY, String(clamped));
    }
  };

  // Searchable Partida Combobox state (defaults to Rev. 4 109 partidas 6.1–6.20)
  const [partidaCatalogSource, setPartidaCatalogSource] = useState<'valuacion17' | 'computos'>('computos');
  const [chapterQuickFilter, setChapterQuickFilter] = useState<string>('ALL');
  const [partidaDropdownOpen, setPartidaDropdownOpen] = useState(false);
  const [partidaSearch, setPartidaSearch] = useState('');
  const partidaBoxRef = useRef<HTMLDivElement | null>(null);
  const lastConsumedTargetKeyRef = useRef<number>(0);

  // Access Gate State (session token kept strictly in React memory)
  const [authMode, setAuthMode] = useState<ModuleAuthMode>('loading');
  const [resolvedApiBase, setResolvedApiBase] = useState<string>('/api/testigos-auth');
  const [accessToken, setAccessToken] = useState<string | null>(null);
  const [pinInput, setPinInput] = useState('');
  const [pinConfirmInput, setPinConfirmInput] = useState('');
  const [showPin, setShowPin] = useState(false);
  const [authSubmitting, setAuthSubmitting] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  // Drag & drop highlight state
  const [dragOverSlot, setDragOverSlot] = useState<PhotoSlotKey | null>(null);
  const [isGenerating, setIsGenerating] = useState(false);
  const [isGeneratingPdf, setIsGeneratingPdf] = useState(false);
  const [feedbackMessage, setFeedbackMessage] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  // Digital signatures (Contratista + PDVSA) per active page with worldwide Firestore sync
  const [sigTarget, setSigTarget] = useState<SignatureModalTarget | null>(null);
  const [shareTarget, setShareTarget] = useState<RemoteSignShareTarget | null>(null);
  const [deepLinkDocKey] = useState<string | null>(() => {
    const link = readRemoteSignDeepLink();
    return link?.docKey?.startsWith('testigo_') ? link.docKey : null;
  });

  const remoteDocKey = useMemo(() => {
    if (deepLinkDocKey) return deepLinkDocKey;
    const valKey = sanitizeRemoteKey(form.valuacionNumero || '0');
    const tankKey = sanitizeRemoteKey(form.lugarActividad || 'TANQUE');
    const partKey = sanitizeRemoteKey(form.partidaCodigo || activePage.id);
    return `testigo_v${valKey}_${tankKey}_${partKey}`;
  }, [deepLinkDocKey, form.valuacionNumero, form.lugarActividad, form.partidaCodigo, activePage.id]);

  const {
    remoteBySlot,
    cloudActive,
    canWriteCloud,
    isLoading: remoteLoading,
    isSyncing: remoteSyncing,
    lastError: remoteLastError,
    saveSignatureToCloud,
    removeSignatureFromCloud,
    syncBatchToCloud,
  } = useRemoteDocumentSignatures(
    remoteDocKey,
    useCallback(
      (bySlot: Record<string, RemoteSignatureDocRecord>) => {
        if (Object.keys(bySlot).length === 0) return;
        setSignatures((prev) => ({
          contratista: bySlot.contratista
            ? remoteDocToDigitalSignature(bySlot.contratista)
            : prev.contratista,
          pdvsa: bySlot.pdvsa
            ? remoteDocToDigitalSignature(bySlot.pdvsa)
            : prev.pdvsa,
        }));
      },
      [setSignatures]
    )
  );

  // Auto-open signature pad if entering from a remote link (?signDoc=testigo_...&signSlot=...)
  useEffect(() => {
    const link = readRemoteSignDeepLink();
    if (!link || link.docKey !== remoteDocKey || !link.slotKey) return;
    if (link.slotKey !== 'contratista' && link.slotKey !== 'pdvsa') return;
    const isCtr = link.slotKey === 'contratista';
    setSigTarget({
      kind: 'approval',
      id: link.slotKey,
      label: isCtr ? `Por: ${form.contratista}` : 'Por: PDVSA',
      contextTitle: `Testigo Fotográfico Partida ${form.partidaCodigo || '—'} · ${form.lugarActividad}`,
      name: isCtr ? form.representanteContratista : form.solicitadoPor,
      role: isCtr ? 'Representante Contratista' : 'Inspector / Solicitado por PDVSA',
      organization: isCtr ? form.contratista : form.cliente,
      existing: isCtr ? signatures.contratista : signatures.pdvsa,
      matchingCount: 0,
    });
    clearRemoteSignSlotFromUrl();
  }, [
    remoteDocKey,
    form.contratista,
    form.cliente,
    form.representanteContratista,
    form.solicitadoPor,
    form.partidaCodigo,
    form.lugarActividad,
    signatures.contratista,
    signatures.pdvsa,
  ]);

  const remoteSyncedIds = useMemo(() => {
    const out: Record<string, boolean> = {};
    Object.keys(remoteBySlot).forEach((k) => {
      out[k] = true;
    });
    return out;
  }, [remoteBySlot]);

  const localPendingCount = useMemo(() => {
    let count = 0;
    if (signatures.contratista?.dataUrl && !remoteBySlot.contratista) count += 1;
    if (signatures.pdvsa?.dataUrl && !remoteBySlot.pdvsa) count += 1;
    return count;
  }, [signatures, remoteBySlot]);

  const controlledSigItems: ControlledSignatureItem[] = useMemo(
    () => [
      {
        id: 'contratista',
        label: `Por: ${form.contratista || 'CONTRATISTA'}`,
        name: form.representanteContratista || '—',
        role: 'Representante Contratista',
        organization: form.contratista || 'CONTRATISTA',
        signature: signatures.contratista,
      },
      {
        id: 'pdvsa',
        label: 'Por: PDVSA',
        name: form.solicitadoPor || '—',
        role: 'Inspección / Solicitado por PDVSA',
        organization: form.cliente || 'PDVSA',
        signature: signatures.pdvsa,
      },
    ],
    [form.contratista, form.representanteContratista, form.solicitadoPor, form.cliente, signatures]
  );

  const openSignModalFor = (slotKey: 'contratista' | 'pdvsa', pageIdx?: number) => {
    const targetIdx = pageIdx ?? safeActiveIndex;
    const targetPage = pages[targetIdx] ?? activePage;
    if (targetIdx !== safeActiveIndex) setActivePageIndex(targetIdx);
    const tf = targetPage.form;
    const ts = targetPage.signatures;
    const isCtr = slotKey === 'contratista';
    setSigTarget({
      kind: 'approval',
      id: slotKey,
      label: isCtr ? `Por: ${tf.contratista || 'CONTRATISTA'}` : 'Por: PDVSA',
      contextTitle: `Testigo Fotográfico Partida ${tf.partidaCodigo || '—'} · ${tf.lugarActividad} (Pág. ${targetIdx + 1})`,
      name: isCtr ? tf.representanteContratista : tf.solicitadoPor,
      role: isCtr ? 'Representante Contratista' : 'Inspector / Solicitado por PDVSA',
      organization: isCtr ? tf.contratista : tf.cliente,
      existing: isCtr ? ts.contratista : ts.pdvsa,
      matchingCount: 0,
    });
  };

  const openShareModalFor = (slotKey?: 'contratista' | 'pdvsa', pageIdx?: number) => {
    const targetIdx = pageIdx ?? safeActiveIndex;
    const targetPage = pages[targetIdx] ?? activePage;
    if (targetIdx !== safeActiveIndex) setActivePageIndex(targetIdx);
    const tf = targetPage.form;
    const valKey = sanitizeRemoteKey(tf.valuacionNumero || '0');
    const tankKey = sanitizeRemoteKey(tf.lugarActividad || 'TANQUE');
    const partKey = sanitizeRemoteKey(tf.partidaCodigo || targetPage.id);
    const targetDocKey = deepLinkDocKey ?? `testigo_v${valKey}_${tankKey}_${partKey}`;
    const isCtr = slotKey === 'contratista';
    setShareTarget({
      docKey: targetDocKey,
      docTitle: `Testigo Fotográfico Partida ${tf.partidaCodigo || '—'} · Val. ${tf.valuacionNumero} (${tf.lugarActividad})`,
      slotKey,
      slotKind: 'approval',
      slotLabel: slotKey ? (isCtr ? `Por: ${tf.contratista}` : 'Por: PDVSA') : undefined,
      signerName: slotKey
        ? isCtr
          ? tf.representanteContratista
          : tf.solicitadoPor
        : undefined,
      signerRole: slotKey
        ? isCtr
          ? 'Representante Contratista'
          : 'Inspector / Solicitado por PDVSA'
        : undefined,
      signerOrg: slotKey ? (isCtr ? tf.contratista : tf.cliente) : undefined,
      tank: tf.lugarActividad,
    });
  };

  const clearSignatureSlot = (slotKey: 'contratista' | 'pdvsa', pageIdx?: number) => {
    const targetIdx = pageIdx ?? safeActiveIndex;
    setPages((prev) =>
      prev.map((p, idx) =>
        idx === targetIdx
          ? { ...p, signatures: { ...p.signatures, [slotKey]: undefined } }
          : p
      )
    );
    if (targetIdx === safeActiveIndex) {
      void removeSignatureFromCloud(slotKey);
    }
  };

  const loadAuthStatus = useCallback(async () => {
    setAuthMode('loading');
    setAuthError(null);
    const resolved = await resolveModuleAuthStatus('testigos', '/api/testigos-auth');
    setResolvedApiBase(resolved.resolvedBasePath);
    setAuthMode(resolved.mode);
  }, []);

  useEffect(() => {
    void loadAuthStatus();
  }, [loadAuthStatus]);

  const handleAuthSubmit = async (e: FormEvent) => {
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
        await saveLocalPasscodeVerifier('testigos', trimmed);
        setAccessToken(createLocalSessionToken('testigos'));
        setPinInput('');
        setPinConfirmInput('');
        setShowPin(false);
        setAuthError(null);
        return;
      }

      if (authMode === 'local_claimed') {
        const validLocal = await verifyLocalPasscode('testigos', trimmed);
        if (!validLocal) {
          setAuthError('Clave incorrecta. Verifica e intenta nuevamente.');
          return;
        }
        setAccessToken(createLocalSessionToken('testigos'));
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
        const validLocal = await verifyLocalPasscode('testigos', trimmed);
        if (validLocal) {
          setAccessToken(createLocalSessionToken('testigos'));
          setPinInput('');
          setPinConfirmInput('');
          setShowPin(false);
          setAuthError(null);
          return;
        }
        const resolved = await resolveModuleAuthStatus('testigos', '/api/testigos-auth');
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

      void saveLocalPasscodeVerifier('testigos', trimmed);
      setAccessToken(data.token);
      setPinInput('');
      setPinConfirmInput('');
      setShowPin(false);
      setAuthError(null);
    } catch {
      const validLocal = await verifyLocalPasscode('testigos', trimmed);
      if (validLocal) {
        setAccessToken(createLocalSessionToken('testigos'));
        setPinInput('');
        setPinConfirmInput('');
        setShowPin(false);
        setAuthError(null);
        return;
      }
      const resolved = await resolveModuleAuthStatus('testigos', '/api/testigos-auth');
      setAuthMode(resolved.mode);
      setAuthError('Sin conexión al servidor. Puedes continuar en modo local.');
    } finally {
      setAuthSubmitting(false);
    }
  };

  const handleLockModule = () => {
    setAccessToken(null);
    setPinInput('');
    setPinConfirmInput('');
    setAuthError(null);
    setShowPin(false);
    void loadAuthStatus();
  };

  const defaultPdvsaLogoUrl = useMemo(
    () =>
      `data:image/svg+xml;charset=utf-8,${encodeURIComponent(buildDefaultPdvsaLogoSvgString())}`,
    []
  );

  const activeContratistaLogoUrl =
    customContratistaLogo ?? DEFAULT_CONTRATISTA_LOGO_DATA_URL;
  const activePdvsaLogoUrl = customPdvsaLogo ?? defaultPdvsaLogoUrl;

  const generatedFilename = useMemo(
    () =>
      buildTestigoMultiPageFilename(
        pages.length,
        form.valuacionNumero,
        'docx',
        form.partidaCodigo,
        form.lugarActividad
      ),
    [pages.length, form.valuacionNumero, form.partidaCodigo, form.lugarActividad]
  );

  const livePartidasCatalog = useLivePartidasCatalog();

  const activePartidasCatalog = useMemo(() => {
    if (partidaCatalogSource === 'computos') {
      return livePartidasCatalog.items.map((item) => ({
        codigo: item.codigo,
        descripcion: `${item.descripcion.toUpperCase()} (${item.cantidad.toLocaleString('es-VE')} ${item.unidad})`,
      }));
    }
    return PARTIDAS_CATALOGO_PDVSA;
  }, [partidaCatalogSource, livePartidasCatalog.items]);

  const activePartidaDescriptionMap = useMemo(() => {
    const map: Record<string, string> = { ...PARTIDA_BY_CODE };
    if (partidaCatalogSource === 'computos') {
      livePartidasCatalog.items.forEach((item) => {
        map[item.codigo] = item.descripcion.toUpperCase();
      });
    }
    return map;
  }, [partidaCatalogSource, livePartidasCatalog.items]);

  const filteredPartidas = useMemo(() => {
    const q = partidaSearch.trim().toLowerCase();
    return activePartidasCatalog.filter((item) => {
      if (
        partidaCatalogSource === 'computos' &&
        chapterQuickFilter !== 'ALL' &&
        item.codigo !== chapterQuickFilter &&
        !item.codigo.startsWith(`${chapterQuickFilter}.`)
      ) {
        return false;
      }
      if (!q) return true;
      return (
        item.codigo.toLowerCase().includes(q) ||
        item.descripcion.toLowerCase().includes(q)
      );
    });
  }, [activePartidasCatalog, partidaSearch, partidaCatalogSource, chapterQuickFilter]);

  useEffect(() => {
    if (!initialPartidaTarget) return;
    if (lastConsumedTargetKeyRef.current === initialPartidaTarget.launchKey) return;
    lastConsumedTargetKeyRef.current = initialPartidaTarget.launchKey;

    setPartidaCatalogSource('computos');
    if (initialPartidaTarget.chapterCode) {
      setChapterQuickFilter(initialPartidaTarget.chapterCode);
    }
    const targetCode = initialPartidaTarget.partidaCode || initialPartidaTarget.chapterCode || '';
    if (targetCode) {
      const matched = livePartidasCatalog.items.find((i) => i.codigo === targetCode);
      const rawDesc = matched ? matched.descripcion.toUpperCase() : PARTIDA_BY_CODE[targetCode] ?? '';
      const lugar = initialPartidaTarget.tankLabel || form.lugarActividad;
      const concise = buildConciseFieldsForPartida(targetCode, rawDesc, lugar);
      setForm((prev) => ({
        ...prev,
        lugarActividad: initialPartidaTarget.tankLabel || prev.lugarActividad,
        partidaCodigo: targetCode,
        servicio: concise.servicio,
        partidaDescripcion: concise.partidaDescripcion,
        resumenActividad: concise.resumenActividad,
      }));
    }
    onConsumePartidaTarget?.();
  }, [initialPartidaTarget]);

  useEffect(() => {
    const handleOutsideClick = (e: MouseEvent) => {
      if (
        partidaBoxRef.current &&
        !partidaBoxRef.current.contains(e.target as Node)
      ) {
        setPartidaDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, []);

  const showToast = (type: 'success' | 'error', text: string) => {
    setFeedbackMessage({ type, text });
    window.setTimeout(() => {
      setFeedbackMessage((curr) => (curr?.text === text ? null : curr));
    }, 4000);
  };

  // Automatically enable a fresh identical follow-up page whenever the last page is filled out
  useEffect(() => {
    if (pages.length === 0) return;
    const lastPage = pages[pages.length - 1];
    if (!isTestigoPageComplete(lastPage)) return;
    if (suppressAutoAppendForIdRef.current.has(lastPage.id)) return;

    const nextPageNumber = pages.length + 1;
    const prevPageNumber = pages.length;
    setPages((prev) => {
      if (prev.length === 0) return prev;
      const currentLast = prev[prev.length - 1];
      if (
        !isTestigoPageComplete(currentLast) ||
        suppressAutoAppendForIdRef.current.has(currentLast.id)
      ) {
        return prev;
      }
      return [...prev, createFollowUpTestigoPage(currentLast.form)];
    });
    const text = `Página ${prevPageNumber} completada. Se habilitó automáticamente la Página ${nextPageNumber} igual para seguir registrando.`;
    setFeedbackMessage({ type: 'success', text });
    window.setTimeout(() => {
      setFeedbackMessage((curr) => (curr?.text === text ? null : curr));
    }, 6000);
  }, [pages]);

  const handleAddManualPage = () => {
    const sourceForm = pages[pages.length - 1]?.form ?? form;
    const lastId = pages[pages.length - 1]?.id;
    if (lastId) suppressAutoAppendForIdRef.current.delete(lastId);
    const nextPage = createFollowUpTestigoPage(sourceForm);
    setPages((prev) => [...prev, nextPage]);
    setActivePageIndex(pages.length);
    setPartidaSearch('');
    showToast(
      'success',
      `Se habilitó la Página ${pages.length + 1} con los datos fijos conservados.`
    );
  };

  const handleDeletePage = (idxToDelete: number) => {
    if (pages.length <= 1) return;
    const isDeletingLast = idxToDelete === pages.length - 1;
    if (isDeletingLast && idxToDelete > 0) {
      suppressAutoAppendForIdRef.current.add(pages[idxToDelete - 1].id);
    }
    setPages((prev) => prev.filter((_, idx) => idx !== idxToDelete));
    setActivePageIndex((prevIdx) => {
      if (prevIdx > idxToDelete) return prevIdx - 1;
      if (prevIdx === idxToDelete) return Math.max(0, idxToDelete - 1);
      return prevIdx;
    });
    showToast('success', `Página ${idxToDelete + 1} eliminada del registro.`);
  };

  const handleSelectPartida = (codigo: string, targetPageIdx?: number) => {
    const idx = targetPageIdx ?? safeActiveIndex;
    const targetPage = pages[idx] ?? activePage;
    const rawDesc =
      activePartidaDescriptionMap[codigo] ??
      livePartidasCatalog.items.find((i) => i.codigo === codigo)?.descripcion ??
      PARTIDA_BY_CODE[codigo] ??
      '';
    const concise = buildConciseFieldsForPartida(
      codigo,
      rawDesc,
      targetPage.form.lugarActividad
    );
    setPages((prev) =>
      prev.map((p, i) =>
        i === idx
          ? {
              ...p,
              form: {
                ...p.form,
                partidaCodigo: codigo,
                servicio: concise.servicio,
                partidaDescripcion: concise.partidaDescripcion,
                resumenActividad: concise.resumenActividad,
              },
            }
          : p
      )
    );
    if (idx !== safeActiveIndex) setActivePageIndex(idx);
    setPartidaDropdownOpen(false);
    setPartidaSearch('');
    showToast(
      'success',
      `Partida ${codigo} cargada en Página ${idx + 1}: Servicio, Resumen y Descripción actualizados.`
    );
  };

  const handleSuggestSummary = () => {
    if (!form.partidaCodigo) {
      showToast('error', 'Seleccione primero un N° de Partida para sugerir la redacción técnica.');
      return;
    }
    const rawDesc =
      activePartidaDescriptionMap[form.partidaCodigo] ?? form.partidaDescripcion;
    const concise = buildConciseFieldsForPartida(
      form.partidaCodigo,
      rawDesc,
      form.lugarActividad
    );
    setForm((prev) => ({
      ...prev,
      servicio: concise.servicio,
      partidaDescripcion: concise.partidaDescripcion,
      resumenActividad: concise.resumenActividad,
    }));
  };

  const handlePhotoFile = async (slot: PhotoSlotKey, file: File | undefined) => {
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      showToast('error', 'Seleccione únicamente archivos de imagen (JPG, PNG, WebP).');
      return;
    }
    try {
      const normalized = await normalizeImageFileToSlot(file, 1280);
      setPhotos((prev) => ({ ...prev, [slot]: normalized }));
    } catch {
      showToast('error', `No se pudo procesar la imagen para ${PHOTO_SLOT_LABELS[slot]}.`);
    }
  };

  const handleDropPhoto = (slot: PhotoSlotKey, e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragOverSlot(null);
    const file = e.dataTransfer.files?.[0];
    void handlePhotoFile(slot, file);
  };

  const handleUploadCustomLogo = async (
    target: 'contratista' | 'pdvsa',
    file: File | undefined
  ) => {
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      showToast('error', 'El logo debe ser una imagen válida (PNG o JPG).');
      return;
    }
    try {
      const normalized = await normalizeImageFileToSlot(file, 640);
      if (target === 'contratista') {
        setCustomContratistaLogo(normalized.dataUrl);
        saveStoredLogo(TESTIGO_LOGO_CONTRATISTA_KEY, normalized.dataUrl);
      } else {
        setCustomPdvsaLogo(normalized.dataUrl);
        saveStoredLogo(TESTIGO_LOGO_PDVSA_KEY, normalized.dataUrl);
      }
      showToast('success', 'Logo guardado en el navegador para próximas sesiones.');
    } catch {
      showToast('error', 'No se pudo cargar el archivo de logo.');
    }
  };

  const handleClearForNewPartida = () => {
    setForm((prev) => ({
      ...prev,
      partidaCodigo: '',
      partidaDescripcion: '',
      resumenActividad: '',
      editarDescripcionManual: false,
    }));
    setPhotos({
      antes: null,
      durante: null,
      despues: null,
    });
    setPartidaSearch('');
    showToast(
      'success',
      `Página ${safeActiveIndex + 1}: partida, resumen y fotos limpiados. Datos fijos y logos conservados.`
    );
  };

  const handleGenerateDocx = async () => {
    setIsGenerating(true);
    try {
      const blob = await buildTestigoValuacionDocxBlob({
        form,
        photos,
        pages,
        logos: {
          contratistaDataUrl: activeContratistaLogoUrl,
          pdvsaDataUrl: customPdvsaLogo,
          contratistaScale: contratistaLogoScale,
          pdvsaScale: pdvsaLogoScale,
        },
        signatures,
      });
      triggerBlobDownload(blob, generatedFilename);
      showToast(
        'success',
        `Word generado (${pages.length} ${pages.length === 1 ? 'página' : 'páginas'}): ${generatedFilename}`
      );
    } catch (err) {
      showToast(
        'error',
        err instanceof Error
          ? err.message
          : 'Error al generar el documento Word (.docx).'
      );
    } finally {
      setIsGenerating(false);
    }
  };

  const handleGeneratePdf = async () => {
    setIsGeneratingPdf(true);
    try {
      const pdfName = buildTestigoMultiPageFilename(
        pages.length,
        form.valuacionNumero,
        'pdf',
        form.partidaCodigo,
        form.lugarActividad
      );
      const blob = await buildTestigoValuacionPdfBlob({
        form,
        photos,
        pages,
        logos: {
          contratistaDataUrl: activeContratistaLogoUrl,
          pdvsaDataUrl: customPdvsaLogo,
          contratistaScale: contratistaLogoScale,
          pdvsaScale: pdvsaLogoScale,
        },
        signatures,
      });
      triggerBlobDownload(blob, pdfName);
      showToast(
        'success',
        `PDF exacto generado (${pages.length} ${pages.length === 1 ? 'página' : 'páginas'}): ${pdfName}`
      );
    } catch (err) {
      showToast(
        'error',
        err instanceof Error
          ? err.message
          : 'Error al generar el documento PDF.'
      );
    } finally {
      setIsGeneratingPdf(false);
    }
  };

  const uploadedPhotoCount = countTestigoPagePhotos(activePage);
  const completedPagesCount = useMemo(
    () => pages.filter(isTestigoPageComplete).length,
    [pages]
  );

  if (!accessToken && !deepLinkDocKey) {
    return (
      <div className="mx-auto flex min-h-[520px] max-w-md items-center justify-center py-6">
        <div className="w-full rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
          <div className="mb-5 flex flex-col items-center text-center">
            <OfficialLogo className="mb-3 h-10 w-auto" heightPx={38} />
            <div className="mb-2 flex h-11 w-11 items-center justify-center rounded-full border border-blue-200 bg-blue-50 text-blue-900">
              <Lock className="h-5 w-5" />
            </div>
            <h2 className="text-base font-bold text-slate-900">
              Acceso Protegido · Testigos Fotográficos
            </h2>
            <p className="mt-1 text-xs text-slate-600">
              Generador Automático Word (.docx) — Valuación PDVSA / Hoja 6.2.4
            </p>
          </div>

          {authMode === 'loading' ? (
            <div className="flex flex-col items-center gap-2 py-6 text-xs text-slate-600">
              <Loader2 className="h-5 w-5 animate-spin text-blue-800" />
              <span>Verificando estado de seguridad...</span>
            </div>
          ) : (
            <form onSubmit={(e) => void handleAuthSubmit(e)} className="space-y-4">
              {authMode === 'needs_claim' && (
                <div className="rounded-lg border border-sky-200 bg-sky-50 p-3 text-[11px] leading-relaxed text-sky-950">
                  <p className="font-bold">Configuración inicial de clave (1 sola vez)</p>
                  <p className="mt-0.5 text-sky-900">
                    Registra la clave de acceso del módulo (también puedes definir{' '}
                    <code className="font-mono font-semibold">TESTIGOS_ACCESS_PASSCODE</code>{' '}
                    en Secrets). Se almacenará cifrada en el servidor y en este dispositivo.
                  </p>
                </div>
              )}

              {authMode === 'local_needs_claim' && (
                <div className="rounded-lg border border-sky-200 bg-sky-50 p-3 text-[11px] leading-relaxed text-sky-950">
                  <div className="flex items-start justify-between gap-2">
                    <p className="font-bold">Modo autónomo / PWA (sin servidor)</p>
                    <button
                      type="button"
                      onClick={() => void loadAuthStatus()}
                      className="inline-flex shrink-0 items-center gap-1 rounded border border-sky-300 bg-white px-2 py-0.5 text-[10px] font-semibold text-sky-900 hover:bg-sky-100"
                    >
                      <RotateCcw className="h-3 w-3" />
                      <span>Reintentar servidor</span>
                    </button>
                  </div>
                  <p className="mt-1 text-sky-900">
                    Define la clave de acceso para este dispositivo (se cifra con PBKDF2-SHA256 en tu navegador para operar offline o en app instalada).
                  </p>
                </div>
              )}

              {authMode === 'local_claimed' && (
                <div className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-[11px] text-slate-700">
                  <span>Verificación local segura activa (modo sin conexión).</span>
                  <button
                    type="button"
                    onClick={() => void loadAuthStatus()}
                    className="inline-flex shrink-0 items-center gap-1 rounded border border-slate-300 bg-white px-2 py-0.5 text-[10px] font-semibold text-slate-800 hover:bg-slate-100"
                  >
                    <RotateCcw className="h-3 w-3" />
                    <span>Servidor</span>
                  </button>
                </div>
              )}

              <div>
                <label
                  htmlFor="testigos-access-pin"
                  className="mb-1.5 block text-xs font-semibold text-slate-700"
                >
                  {authMode === 'needs_claim' || authMode === 'local_needs_claim'
                    ? 'Definir clave de acceso del módulo'
                    : 'Ingresa la clave de acceso'}
                </label>
                <div className="relative">
                  <KeyRound className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    id="testigos-access-pin"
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
                    className="w-full rounded-md border border-slate-300 bg-white py-2 pr-10 pl-9 font-mono text-sm font-semibold tracking-wider text-slate-900 focus:border-blue-800 focus:outline-none"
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
                    htmlFor="testigos-access-pin-confirm"
                    className="mb-1.5 block text-xs font-semibold text-slate-700"
                  >
                    Confirmar clave de acceso
                  </label>
                  <input
                    id="testigos-access-pin-confirm"
                    type={showPin ? 'text' : 'password'}
                    inputMode="numeric"
                    autoComplete="off"
                    value={pinConfirmInput}
                    onChange={(e) => {
                      setPinConfirmInput(e.target.value);
                      if (authError) setAuthError(null);
                    }}
                    placeholder="Repite la clave..."
                    className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 font-mono text-sm font-semibold tracking-wider text-slate-900 focus:border-blue-800 focus:outline-none"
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
                className="inline-flex w-full items-center justify-center gap-2 rounded-md bg-blue-900 px-4 py-2.5 text-xs font-bold text-white transition-colors hover:bg-blue-800 disabled:opacity-60"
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
                        ? 'Guardar clave y abrir módulo'
                        : 'Desbloquear módulo'}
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

  return (
    <div className="space-y-4">
      {/* Top Action Header */}
      <div className="no-print flex flex-col justify-between gap-3 rounded-lg border border-slate-200 bg-white p-4 lg:flex-row lg:items-center">
        <div className="flex min-w-0 items-center gap-3">
          <OfficialLogo className="h-9 w-auto" heightPx={34} />
          <div className="min-w-0">
            <h2 className="truncate text-sm font-bold text-slate-900 sm:text-base">
              Generador Automático de Testigos Fotográficos - Valuación PDVSA
            </h2>
            <p className="truncate text-xs text-slate-500">
              Normativa PDVSA / ISO 9001:2015 · Formato Estándar Hoja 6.2.4 ·{' '}
              <span className="font-mono font-semibold text-slate-700 tabular-nums">
                {pages.length} {pages.length === 1 ? 'pág.' : 'págs.'} ({completedPagesCount} listas) · {uploadedPhotoCount}/3 fotos · {generatedFilename}
              </span>
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleLockModule}
            title="Bloquear módulo y requerir clave nuevamente"
            className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 transition-colors hover:border-rose-300 hover:bg-rose-50 hover:text-rose-800"
          >
            <Lock className="h-3.5 w-3.5" />
            <span>Bloquear</span>
          </button>

          <button
            type="button"
            onClick={handleClearForNewPartida}
            className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50"
          >
            <Eraser className="h-3.5 w-3.5 text-slate-600" />
            <span>Limpiar para nueva partida</span>
          </button>

          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50"
          >
            <Printer className="h-3.5 w-3.5 text-slate-700" />
            <span>Imprimir</span>
          </button>

          <button
            type="button"
            disabled={isGeneratingPdf}
            onClick={() => void handleGeneratePdf()}
            className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md bg-rose-700 px-3.5 py-2 text-xs font-bold text-white transition-colors hover:bg-rose-800 disabled:opacity-60"
          >
            <FileDown className="h-4 w-4" />
            <span>
              {isGeneratingPdf ? 'Generando PDF...' : 'Descargar PDF Exacto'}
            </span>
          </button>

          <button
            type="button"
            disabled={isGenerating}
            onClick={() => void handleGenerateDocx()}
            className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md bg-blue-900 px-4 py-2 text-xs font-bold text-white transition-colors hover:bg-blue-800 disabled:opacity-60"
          >
            <FileDown className="h-4 w-4" />
            <span>
              {isGenerating
                ? 'Generando Word...'
                : 'Descargar Word (.docx)'}
            </span>
          </button>
        </div>
      </div>

      {feedbackMessage && (
        <div
          role="status"
          className={`no-print flex items-center justify-between gap-2 rounded-md border px-3.5 py-2 text-xs font-medium ${
            feedbackMessage.type === 'success'
              ? 'border-emerald-300 bg-emerald-50 text-emerald-900'
              : 'border-rose-300 bg-rose-50 text-rose-900'
          }`}
        >
          <span>{feedbackMessage.text}</span>
          <button
            type="button"
            onClick={() => setFeedbackMessage(null)}
            className="text-xs font-bold underline"
          >
            Cerrar
          </button>
        </div>
      )}

      {/* Multi-Page Dossier Navigation Strip */}
      <div className="no-print flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white px-3.5 py-2.5">
        <div className="flex min-w-0 flex-wrap items-center gap-1.5">
          <span className="mr-1 text-xs font-bold text-slate-700">
            Hojas ({pages.length}):
          </span>
          {pages.map((p, idx) => {
            const isActive = idx === safeActiveIndex;
            const complete = isTestigoPageComplete(p);
            const pCount = countTestigoPagePhotos(p);
            return (
              <button
                key={p.id}
                type="button"
                onClick={() => setActivePageIndex(idx)}
                className={`inline-flex shrink-0 items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs font-semibold transition-colors ${
                  isActive
                    ? 'border-blue-900 bg-blue-900 text-white'
                    : complete
                      ? 'border-emerald-300 bg-emerald-50 text-emerald-900 hover:bg-emerald-100'
                      : 'border-slate-300 bg-slate-50 text-slate-700 hover:bg-slate-100'
                }`}
              >
                <span>Pág. {idx + 1}</span>
                {complete ? (
                  <Check
                    className={`h-3 w-3 ${isActive ? 'text-emerald-300' : 'text-emerald-700'}`}
                  />
                ) : (
                  <span
                    className={`font-mono text-[10px] tabular-nums ${
                      isActive ? 'text-blue-200' : 'text-slate-500'
                    }`}
                  >
                    {pCount}/3
                  </span>
                )}
                {p.form.partidaCodigo && (
                  <span
                    className={`hidden font-mono text-[10px] sm:inline ${
                      isActive ? 'text-blue-100' : 'text-slate-500'
                    }`}
                  >
                    · {p.form.partidaCodigo}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={handleAddManualPage}
            className="inline-flex shrink-0 items-center gap-1 rounded-md border border-blue-300 bg-blue-50 px-2.5 py-1 text-xs font-bold text-blue-900 transition-colors hover:bg-blue-100"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Nueva página</span>
          </button>
          {pages.length > 1 && (
            <button
              type="button"
              onClick={() => handleDeletePage(safeActiveIndex)}
              title={`Eliminar Página ${safeActiveIndex + 1}`}
              className="inline-flex shrink-0 items-center gap-1 rounded-md border border-rose-200 bg-rose-50 px-2 py-1 text-xs font-semibold text-rose-800 transition-colors hover:bg-rose-100"
            >
              <Trash2 className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Eliminar Pág. {safeActiveIndex + 1}</span>
            </button>
          )}
        </div>
      </div>

      {/* Split Workspace: Left Form (5 cols) + Right Real-Time Sheet Preview (7 cols) */}
      <div className="grid grid-cols-1 items-start gap-4 xl:grid-cols-12 print:block">
        {/* LEFT COLUMN: Input Form */}
        <div className="no-print space-y-4 xl:col-span-5">
          {/* 1. Datos de Control y Valuación */}
          <section className="rounded-lg border border-slate-200 bg-white p-4">
            <h3 className="mb-3 border-b border-slate-200 pb-2 text-xs font-bold tracking-wide text-slate-900 uppercase">
              01. Datos de Control y Valuación
            </h3>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-[11px] font-semibold text-slate-700">
                  Valuación N°
                </label>
                <input
                  type="text"
                  value={form.valuacionNumero}
                  onChange={(e) =>
                    setForm((prev) => ({ ...prev, valuacionNumero: e.target.value }))
                  }
                  placeholder="17"
                  className="w-full rounded-md border border-slate-300 px-2.5 py-1.5 font-mono text-xs font-semibold text-slate-900 focus:border-blue-800 focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1 block text-[11px] font-semibold text-slate-700">
                  Contrato N°
                </label>
                <input
                  type="text"
                  value={form.contratoNumero}
                  onChange={(e) =>
                    setForm((prev) => ({ ...prev, contratoNumero: e.target.value }))
                  }
                  className="w-full rounded-md border border-slate-300 px-2.5 py-1.5 font-mono text-xs font-semibold text-slate-900 focus:border-blue-800 focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1 block text-[11px] font-semibold text-slate-700">
                  Período de Valuación — Desde
                </label>
                <input
                  type="date"
                  value={form.periodoDesde}
                  onChange={(e) =>
                    setForm((prev) => ({ ...prev, periodoDesde: e.target.value }))
                  }
                  className="w-full rounded-md border border-slate-300 px-2.5 py-1.5 font-mono text-xs text-slate-900 focus:border-blue-800 focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1 block text-[11px] font-semibold text-slate-700">
                  Período de Valuación — Hasta
                </label>
                <input
                  type="date"
                  value={form.periodoHasta}
                  onChange={(e) => {
                    const nextHasta = e.target.value;
                    setForm((prev) => ({
                      ...prev,
                      periodoHasta: nextHasta,
                      fechaDocumento: prev.syncFechaConHasta
                        ? nextHasta
                        : prev.fechaDocumento,
                    }));
                  }}
                  className="w-full rounded-md border border-slate-300 px-2.5 py-1.5 font-mono text-xs text-slate-900 focus:border-blue-800 focus:outline-none"
                />
              </div>

              <div>
                <div className="mb-1 flex items-center justify-between gap-2">
                  <label className="text-[11px] font-semibold text-slate-700">
                    Fecha del Documento
                  </label>
                  <label className="inline-flex cursor-pointer items-center gap-1 text-[10px] font-medium text-blue-900">
                    <input
                      type="checkbox"
                      checked={form.syncFechaConHasta}
                      onChange={(e) => {
                        const checked = e.target.checked;
                        setForm((prev) => ({
                          ...prev,
                          syncFechaConHasta: checked,
                          fechaDocumento: checked
                            ? prev.periodoHasta
                            : prev.fechaDocumento,
                        }));
                      }}
                      className="rounded border-slate-300"
                    />
                    <span>Sync &quot;Hasta&quot;</span>
                  </label>
                </div>
                <input
                  type="date"
                  value={form.fechaDocumento}
                  onChange={(e) =>
                    setForm((prev) => ({
                      ...prev,
                      fechaDocumento: e.target.value,
                      syncFechaConHasta: false,
                    }))
                  }
                  className="w-full rounded-md border border-slate-300 px-2.5 py-1.5 font-mono text-xs text-slate-900 focus:border-blue-800 focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1 block text-[11px] font-semibold text-slate-700">
                  Orientación de Hoja Word (.docx)
                </label>
                <div className="grid grid-cols-2 overflow-hidden rounded-md border border-slate-300 bg-slate-50">
                  <button
                    type="button"
                    onClick={() =>
                      setForm((prev) => ({ ...prev, orientacionDocx: 'landscape' }))
                    }
                    className={`px-2 py-1.5 text-[11px] font-semibold transition-colors ${
                      form.orientacionDocx === 'landscape'
                        ? 'bg-blue-900 text-white'
                        : 'text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    Horizontal
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setForm((prev) => ({ ...prev, orientacionDocx: 'portrait' }))
                    }
                    className={`border-l border-slate-300 px-2 py-1.5 text-[11px] font-semibold transition-colors ${
                      form.orientacionDocx === 'portrait'
                        ? 'bg-blue-900 text-white'
                        : 'text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    Vertical Carta
                  </button>
                </div>
              </div>
            </div>
          </section>

          {/* 2. Datos del Contratista y Cliente */}
          <section className="rounded-lg border border-slate-200 bg-white p-4">
            <h3 className="mb-3 border-b border-slate-200 pb-2 text-xs font-bold tracking-wide text-slate-900 uppercase">
              02. Datos del Contratista y Cliente
            </h3>

            <div className="space-y-3">
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                <div className="sm:col-span-2">
                  <label className="mb-1 block text-[11px] font-semibold text-slate-700">
                    Contratista
                  </label>
                  <input
                    type="text"
                    value={form.contratista}
                    onChange={(e) =>
                      setForm((prev) => ({ ...prev, contratista: e.target.value }))
                    }
                    className="w-full rounded-md border border-slate-300 px-2.5 py-1.5 text-xs uppercase text-slate-900 focus:border-blue-800 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-slate-700">
                    RIF Contratista
                  </label>
                  <input
                    type="text"
                    value={form.rifContratista}
                    onChange={(e) =>
                      setForm((prev) => ({ ...prev, rifContratista: e.target.value }))
                    }
                    className="w-full rounded-md border border-slate-300 px-2.5 py-1.5 font-mono text-xs uppercase text-slate-900 focus:border-blue-800 focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                <div className="sm:col-span-2">
                  <label className="mb-1 block text-[11px] font-semibold text-slate-700">
                    Cliente
                  </label>
                  <input
                    type="text"
                    value={form.cliente}
                    onChange={(e) =>
                      setForm((prev) => ({ ...prev, cliente: e.target.value }))
                    }
                    className="w-full rounded-md border border-slate-300 px-2.5 py-1.5 text-xs uppercase text-slate-900 focus:border-blue-800 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-slate-700">
                    RIF Cliente
                  </label>
                  <input
                    type="text"
                    value={form.rifCliente}
                    onChange={(e) =>
                      setForm((prev) => ({ ...prev, rifCliente: e.target.value }))
                    }
                    className="w-full rounded-md border border-slate-300 px-2.5 py-1.5 font-mono text-xs uppercase text-slate-900 focus:border-blue-800 focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-slate-700">
                    Representante Contratista (Firma)
                  </label>
                  <input
                    type="text"
                    value={form.representanteContratista}
                    onChange={(e) =>
                      setForm((prev) => ({
                        ...prev,
                        representanteContratista: e.target.value,
                      }))
                    }
                    className="w-full rounded-md border border-slate-300 px-2.5 py-1.5 text-xs uppercase text-slate-900 focus:border-blue-800 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-slate-700">
                    Solicitado por (PDVSA)
                  </label>
                  <input
                    type="text"
                    value={form.solicitadoPor}
                    onChange={(e) =>
                      setForm((prev) => ({ ...prev, solicitadoPor: e.target.value }))
                    }
                    className="w-full rounded-md border border-slate-300 px-2.5 py-1.5 text-xs uppercase text-slate-900 focus:border-blue-800 focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-[11px] font-semibold text-slate-700">
                  Servicio
                </label>
                <textarea
                  rows={2}
                  value={form.servicio}
                  onChange={(e) =>
                    setForm((prev) => ({ ...prev, servicio: e.target.value }))
                  }
                  className="w-full rounded-md border border-slate-300 p-2 text-xs uppercase text-slate-900 focus:border-blue-800 focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1 block text-[11px] font-semibold text-slate-700">
                  Lugar donde se ejecutó la actividad
                </label>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <select
                    aria-label="Selector rápido de tanque"
                    value={
                      LUGAR_PRESETS.includes(form.lugarActividad.toUpperCase())
                        ? form.lugarActividad.toUpperCase()
                        : '__CUSTOM__'
                    }
                    onChange={(e) => {
                      if (e.target.value !== '__CUSTOM__') {
                        setForm((prev) => ({
                          ...prev,
                          lugarActividad: e.target.value,
                        }));
                      }
                    }}
                    className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-800 focus:border-blue-800 focus:outline-none"
                  >
                    {LUGAR_PRESETS.map((loc) => (
                      <option key={loc} value={loc}>
                        {loc}
                      </option>
                    ))}
                    <option value="__CUSTOM__">Otro texto libre...</option>
                  </select>
                  <input
                    type="text"
                    value={form.lugarActividad}
                    onChange={(e) =>
                      setForm((prev) => ({ ...prev, lugarActividad: e.target.value }))
                    }
                    placeholder="Ej. TANQUE 23-07"
                    className="rounded-md border border-slate-300 px-2.5 py-1.5 text-xs font-semibold uppercase text-slate-900 focus:border-blue-800 focus:outline-none"
                  />
                </div>
              </div>
            </div>
          </section>

          {/* 3. Selección de Partida (Autocompletado BUSCARV) */}
          <section className="rounded-lg border border-slate-200 bg-white p-4">
            <h3 className="mb-3 border-b border-slate-200 pb-2 text-xs font-bold tracking-wide text-slate-900 uppercase">
              03. Selección de Partida (Autocompletado)
            </h3>

            <div className="space-y-3">
              {/* Searchable Partida Dropdown */}
              <div ref={partidaBoxRef} className="relative">
                <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
                  <label className="text-[11px] font-semibold text-slate-700">
                    N° de Partida ({activePartidasCatalog.length} disponibles)
                  </label>
                  <div className="inline-flex overflow-hidden rounded border border-slate-300 bg-slate-50 text-[10px] font-semibold">
                    <button
                      type="button"
                      onClick={() => setPartidaCatalogSource('valuacion17')}
                      className={`px-2 py-0.5 transition-colors ${
                        partidaCatalogSource === 'valuacion17'
                          ? 'bg-blue-900 text-white'
                          : 'text-slate-700 hover:bg-slate-100'
                      }`}
                    >
                      Valuación 17 (49)
                    </button>
                    <button
                      type="button"
                      onClick={() => setPartidaCatalogSource('computos')}
                      className={`border-l border-slate-300 px-2 py-0.5 transition-colors ${
                        partidaCatalogSource === 'computos'
                          ? 'bg-blue-900 text-white'
                          : 'text-slate-700 hover:bg-slate-100'
                      }`}
                    >
                      Cómputos TK 23-01 (109)
                    </button>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setPartidaDropdownOpen((o) => !o)}
                  className="flex w-full items-center justify-between gap-2 rounded-md border border-slate-300 bg-white px-3 py-2 text-left text-xs text-slate-900 hover:bg-slate-50 focus:border-blue-800 focus:outline-none"
                >
                  <span className="truncate">
                    {form.partidaCodigo ? (
                      <>
                        <strong className="font-mono text-blue-900">
                          {form.partidaCodigo}
                        </strong>
                        {' — '}
                        <span>
                          {activePartidaDescriptionMap[form.partidaCodigo] ??
                            (form.partidaDescripcion || 'Personalizada')}
                        </span>
                      </>
                    ) : (
                      <span className="text-slate-400">
                        Seleccione o busque N° de Partida...
                      </span>
                    )}
                  </span>
                  <ChevronDown className="h-4 w-4 shrink-0 text-slate-500" />
                </button>

                {partidaDropdownOpen && (
                  <div className="absolute z-30 mt-1 w-full overflow-hidden rounded-md border border-slate-300 bg-white shadow-lg">
                    <div className="space-y-1.5 border-b border-slate-200 bg-slate-50 p-2">
                      <div className="relative">
                        <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                        <input
                          type="text"
                          autoFocus
                          value={partidaSearch}
                          onChange={(e) => setPartidaSearch(e.target.value)}
                          placeholder="Buscar código (ej. 6.2.4) o palabra clave..."
                          className="w-full rounded border border-slate-300 bg-white py-1.5 pr-2.5 pl-8 text-xs text-slate-900 focus:border-blue-800 focus:outline-none"
                        />
                      </div>
                      {partidaCatalogSource === 'computos' && (
                        <select
                          aria-label="Filtrar por capítulo GTEC"
                          value={chapterQuickFilter}
                          onChange={(e) => setChapterQuickFilter(e.target.value)}
                          className="w-full rounded border border-slate-300 bg-white px-2 py-1 text-[11px] font-semibold text-slate-800 focus:border-blue-800 focus:outline-none"
                        >
                          <option value="ALL">
                            Todos los capítulos (6.1 – 6.20 · {livePartidasCatalog.items.length} partidas)
                          </option>
                          {livePartidasCatalog.chapters.map((ch) => (
                            <option key={ch.codigo} value={ch.codigo}>
                              {ch.codigo} — {ch.titulo} ({ch.items.length})
                            </option>
                          ))}
                        </select>
                      )}
                    </div>
                    <div className="max-h-60 divide-y divide-slate-100 overflow-y-auto">
                      {filteredPartidas.length === 0 ? (
                        <div className="p-3 text-center text-xs text-slate-500">
                          Sin coincidencias para &quot;{partidaSearch}&quot;.
                        </div>
                      ) : (
                        filteredPartidas.map((item) => {
                          const selected = form.partidaCodigo === item.codigo;
                          const isNew =
                            partidaCatalogSource === 'computos' &&
                            livePartidasCatalog.isNewCode(item.codigo);
                          return (
                            <button
                              key={item.codigo}
                              type="button"
                              onClick={() => handleSelectPartida(item.codigo)}
                              className={`flex w-full items-start justify-between gap-2 px-3 py-2 text-left text-xs transition-colors ${
                                isNew
                                  ? NEW_PARTIDA_YELLOW_ROW
                                  : selected
                                    ? 'bg-blue-50 text-blue-950'
                                    : 'hover:bg-slate-50'
                              }`}
                            >
                              <div className="min-w-0">
                                <span
                                  className={`font-mono font-bold ${
                                    isNew ? 'text-yellow-950' : 'text-blue-900'
                                  }`}
                                >
                                  {item.codigo}
                                </span>
                                {isNew && (
                                  <span
                                    className={`ml-1.5 inline-block rounded px-1 py-0.5 text-[9px] font-bold uppercase ${NEW_PARTIDA_YELLOW_BADGE}`}
                                  >
                                    NUEVA
                                  </span>
                                )}
                                <span className="mx-1.5 text-slate-300">·</span>
                                <span className="text-slate-800">{item.descripcion}</span>
                              </div>
                              {selected && (
                                <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-blue-900" />
                              )}
                            </button>
                          );
                        })
                      )}
                    </div>
                  </div>
                )}
              </div>

              {/* Descripción de Partida (Auto-filled read-only + optional edit toggle) */}
              <div>
                <div className="mb-1 flex items-center justify-between gap-2">
                  <label className="text-[11px] font-semibold text-slate-700">
                    Descripción de Partida (Autocompletado)
                  </label>
                  <label className="inline-flex cursor-pointer items-center gap-1 text-[10px] font-medium text-slate-600">
                    <input
                      type="checkbox"
                      checked={form.editarDescripcionManual}
                      onChange={(e) =>
                        setForm((prev) => ({
                          ...prev,
                          editarDescripcionManual: e.target.checked,
                        }))
                      }
                      className="rounded border-slate-300"
                    />
                    <span>Editar manualmente</span>
                  </label>
                </div>
                <textarea
                  rows={2}
                  readOnly={!form.editarDescripcionManual}
                  value={form.partidaDescripcion}
                  onChange={(e) =>
                    setForm((prev) => ({
                      ...prev,
                      partidaDescripcion: e.target.value,
                    }))
                  }
                  placeholder="Se rellena automáticamente al elegir N° de Partida..."
                  className={`w-full rounded-md border p-2 text-xs uppercase focus:outline-none ${
                    form.editarDescripcionManual
                      ? 'border-blue-400 bg-white text-slate-900'
                      : 'border-slate-200 bg-slate-50 text-slate-700'
                  }`}
                />
              </div>

              {/* Resumen de la Actividad Ejecutada + Auto Suggest Button */}
              <div>
                <div className="mb-1 flex flex-wrap items-center justify-between gap-2">
                  <label className="text-[11px] font-semibold text-slate-700">
                    Resumen de la Actividad Ejecutada
                  </label>
                  <button
                    type="button"
                    onClick={handleSuggestSummary}
                    className="inline-flex items-center gap-1 rounded border border-blue-200 bg-blue-50 px-2.5 py-1 text-[11px] font-semibold text-blue-900 transition-colors hover:bg-blue-100"
                  >
                    <Sparkles className="h-3 w-3" />
                    <span>Sugerir redacción técnica</span>
                  </button>
                </div>
                <textarea
                  rows={3}
                  value={form.resumenActividad}
                  onChange={(e) =>
                    setForm((prev) => ({ ...prev, resumenActividad: e.target.value }))
                  }
                  placeholder="Describa las actividades ejecutadas..."
                  className="w-full rounded-md border border-slate-300 p-2 text-xs uppercase text-slate-900 focus:border-blue-800 focus:outline-none"
                />
              </div>
            </div>
          </section>

          {/* 4. Carga de Imágenes (Memoria Fotográfica) & Logos */}
          <section className="rounded-lg border border-slate-200 bg-white p-4">
            <h3 className="mb-3 border-b border-slate-200 pb-2 text-xs font-bold tracking-wide text-slate-900 uppercase">
              04. Memoria Fotográfica y Logos
            </h3>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              {(['antes', 'durante', 'despues'] as PhotoSlotKey[]).map((slot) => {
                const current = photos[slot];
                const isOver = dragOverSlot === slot;
                return (
                  <div
                    key={slot}
                    onDragOver={(e) => {
                      e.preventDefault();
                      setDragOverSlot(slot);
                    }}
                    onDragLeave={() => setDragOverSlot(null)}
                    onDrop={(e) => handleDropPhoto(slot, e)}
                    className={`flex flex-col justify-between rounded-md border p-2.5 transition-colors ${
                      isOver
                        ? 'border-blue-700 bg-blue-50'
                        : 'border-dashed border-slate-300 bg-slate-50/70'
                    }`}
                  >
                    <div className="mb-2 flex items-center justify-between gap-1">
                      <span className="text-[11px] font-bold text-slate-800">
                        {PHOTO_SLOT_LABELS[slot]}
                      </span>
                      {current && (
                        <button
                          type="button"
                          onClick={() =>
                            setPhotos((prev) => ({ ...prev, [slot]: null }))
                          }
                          title="Quitar fotografía"
                          className="text-rose-600 hover:text-rose-800"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>

                    {current ? (
                      <div className="mb-2 flex h-28 items-center justify-center overflow-hidden rounded border border-slate-200 bg-white p-1">
                        <img
                          src={current.dataUrl}
                          alt={PHOTO_SLOT_LABELS[slot]}
                          className="max-h-full max-w-full object-contain"
                        />
                      </div>
                    ) : (
                      <div className="mb-2 flex h-28 flex-col items-center justify-center rounded border border-slate-200 bg-white px-2 text-center text-[11px] text-slate-400">
                        <ImagePlus className="mb-1 h-5 w-5 text-slate-300" />
                        <span>Arrastra o selecciona</span>
                      </div>
                    )}

                    <div className="flex items-center gap-1.5">
                      <label className="flex flex-1 cursor-pointer items-center justify-center gap-1 rounded border border-slate-300 bg-white px-2 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-100">
                        <Upload className="h-3 w-3" />
                        <span>Galería</span>
                        <input
                          type="file"
                          accept="image/*"
                          className="sr-only"
                          onChange={(e) => {
                            void handlePhotoFile(slot, e.target.files?.[0]);
                            e.target.value = '';
                          }}
                        />
                      </label>
                      <label className="flex cursor-pointer items-center justify-center gap-1 rounded border border-slate-300 bg-white px-2 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-100">
                        <Camera className="h-3 w-3" />
                        <span className="sr-only sm:not-sr-only">Cámara</span>
                        <input
                          type="file"
                          accept="image/*"
                          capture="environment"
                          className="sr-only"
                          onChange={(e) => {
                            void handlePhotoFile(slot, e.target.files?.[0]);
                            e.target.value = '';
                          }}
                        />
                      </label>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Optional Custom Logos & Size Controls saved in localStorage */}
            <div className="mt-4 grid grid-cols-1 gap-3 border-t border-slate-200 pt-3 sm:grid-cols-2">
              <div className="rounded-md border border-slate-200 bg-slate-50 p-2.5">
                <div className="mb-1.5 flex items-center justify-between gap-2">
                  <span className="text-[11px] font-bold text-slate-700">
                    Logo Contratista (Izq.)
                  </span>
                  {customContratistaLogo && (
                    <button
                      type="button"
                      onClick={() => {
                        setCustomContratistaLogo(null);
                        saveStoredLogo(TESTIGO_LOGO_CONTRATISTA_KEY, null);
                      }}
                      className="inline-flex items-center gap-1 text-[10px] font-semibold text-slate-600 hover:text-slate-900"
                    >
                      <RotateCcw className="h-3 w-3" />
                      Restaurar oficial
                    </button>
                  )}
                </div>
                <div className="flex items-center justify-between gap-2">
                  <img
                    src={activeContratistaLogoUrl}
                    alt="Logo Contratista"
                    className="h-9 w-auto max-w-[110px] rounded border border-slate-200 bg-white object-contain p-0.5"
                  />
                  <label className="cursor-pointer rounded border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-100">
                    Cambiar logo
                    <input
                      type="file"
                      accept="image/*"
                      className="sr-only"
                      onChange={(e) => {
                        void handleUploadCustomLogo('contratista', e.target.files?.[0]);
                        e.target.value = '';
                      }}
                    />
                  </label>
                </div>
                <div className="mt-2.5 border-t border-slate-200/80 pt-2">
                  <div className="mb-1 flex items-center justify-between gap-2 text-[10px]">
                    <span className="font-semibold text-slate-600">Tamaño</span>
                    <div className="flex items-center gap-1.5">
                      <span className="font-mono font-bold text-slate-800 tabular-nums">
                        {contratistaLogoScale}%
                      </span>
                      {contratistaLogoScale !== 100 && (
                        <button
                          type="button"
                          onClick={() => updateLogoScale('contratista', 100)}
                          className="font-semibold text-blue-900 hover:underline"
                        >
                          100%
                        </button>
                      )}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      aria-label="Reducir tamaño logo contratista"
                      onClick={() => updateLogoScale('contratista', contratistaLogoScale - 10)}
                      className="flex h-6 w-6 shrink-0 items-center justify-center rounded border border-slate-300 bg-white text-xs font-bold text-slate-700 hover:bg-slate-100"
                    >
                      −
                    </button>
                    <input
                      type="range"
                      aria-label="Escala logo contratista"
                      min={TESTIGO_LOGO_SCALE_MIN}
                      max={TESTIGO_LOGO_SCALE_MAX}
                      step={5}
                      value={contratistaLogoScale}
                      onChange={(e) => updateLogoScale('contratista', Number(e.target.value))}
                      className="h-1.5 w-full cursor-pointer accent-blue-900"
                    />
                    <button
                      type="button"
                      aria-label="Ampliar tamaño logo contratista"
                      onClick={() => updateLogoScale('contratista', contratistaLogoScale + 10)}
                      className="flex h-6 w-6 shrink-0 items-center justify-center rounded border border-slate-300 bg-white text-xs font-bold text-slate-700 hover:bg-slate-100"
                    >
                      +
                    </button>
                  </div>
                </div>
              </div>

              <div className="rounded-md border border-slate-200 bg-slate-50 p-2.5">
                <div className="mb-1.5 flex items-center justify-between gap-2">
                  <span className="text-[11px] font-bold text-slate-700">
                    Logo PDVSA (Der.)
                  </span>
                  {customPdvsaLogo && (
                    <button
                      type="button"
                      onClick={() => {
                        setCustomPdvsaLogo(null);
                        saveStoredLogo(TESTIGO_LOGO_PDVSA_KEY, null);
                      }}
                      className="inline-flex items-center gap-1 text-[10px] font-semibold text-slate-600 hover:text-slate-900"
                    >
                      <RotateCcw className="h-3 w-3" />
                      Restaurar
                    </button>
                  )}
                </div>
                <div className="flex items-center justify-between gap-2">
                  <img
                    src={activePdvsaLogoUrl}
                    alt="Logo PDVSA"
                    className="h-9 w-auto max-w-[110px] rounded border border-slate-200 bg-white object-contain p-0.5"
                  />
                  <label className="cursor-pointer rounded border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-100">
                    Cambiar logo
                    <input
                      type="file"
                      accept="image/*"
                      className="sr-only"
                      onChange={(e) => {
                        void handleUploadCustomLogo('pdvsa', e.target.files?.[0]);
                        e.target.value = '';
                      }}
                    />
                  </label>
                </div>
                <div className="mt-2.5 border-t border-slate-200/80 pt-2">
                  <div className="mb-1 flex items-center justify-between gap-2 text-[10px]">
                    <span className="font-semibold text-slate-600">Tamaño</span>
                    <div className="flex items-center gap-1.5">
                      <span className="font-mono font-bold text-slate-800 tabular-nums">
                        {pdvsaLogoScale}%
                      </span>
                      {pdvsaLogoScale !== 100 && (
                        <button
                          type="button"
                          onClick={() => updateLogoScale('pdvsa', 100)}
                          className="font-semibold text-blue-900 hover:underline"
                        >
                          100%
                        </button>
                      )}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      aria-label="Reducir tamaño logo PDVSA"
                      onClick={() => updateLogoScale('pdvsa', pdvsaLogoScale - 10)}
                      className="flex h-6 w-6 shrink-0 items-center justify-center rounded border border-slate-300 bg-white text-xs font-bold text-slate-700 hover:bg-slate-100"
                    >
                      −
                    </button>
                    <input
                      type="range"
                      aria-label="Escala logo PDVSA"
                      min={TESTIGO_LOGO_SCALE_MIN}
                      max={TESTIGO_LOGO_SCALE_MAX}
                      step={5}
                      value={pdvsaLogoScale}
                      onChange={(e) => updateLogoScale('pdvsa', Number(e.target.value))}
                      className="h-1.5 w-full cursor-pointer accent-blue-900"
                    />
                    <button
                      type="button"
                      aria-label="Ampliar tamaño logo PDVSA"
                      onClick={() => updateLogoScale('pdvsa', pdvsaLogoScale + 10)}
                      className="flex h-6 w-6 shrink-0 items-center justify-center rounded border border-slate-300 bg-white text-xs font-bold text-slate-700 hover:bg-slate-100"
                    >
                      +
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </section>

          {/* 5. Fechas de Pie de Página */}
          <section className="rounded-lg border border-slate-200 bg-white p-4">
            <h3 className="mb-3 border-b border-slate-200 pb-2 text-xs font-bold tracking-wide text-slate-900 uppercase">
              05. Fechas de Pie de Página
            </h3>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <div className="mb-1 flex items-center justify-between">
                  <label className="text-[11px] font-semibold text-slate-700">
                    Fecha Entrega
                  </label>
                  {form.fechaEntrega && (
                    <button
                      type="button"
                      onClick={() => setForm((prev) => ({ ...prev, fechaEntrega: '' }))}
                      className="text-[10px] font-semibold text-slate-500 hover:text-slate-800"
                    >
                      Dejar en blanco
                    </button>
                  )}
                </div>
                <input
                  type="date"
                  value={form.fechaEntrega}
                  onChange={(e) =>
                    setForm((prev) => ({ ...prev, fechaEntrega: e.target.value }))
                  }
                  className="w-full rounded-md border border-slate-300 px-2.5 py-1.5 font-mono text-xs text-slate-900 focus:border-blue-800 focus:outline-none"
                />
              </div>

              <div>
                <div className="mb-1 flex items-center justify-between">
                  <label className="text-[11px] font-semibold text-slate-700">
                    Fecha de Inspección
                  </label>
                  {form.fechaInspeccion && (
                    <button
                      type="button"
                      onClick={() =>
                        setForm((prev) => ({ ...prev, fechaInspeccion: '' }))
                      }
                      className="text-[10px] font-semibold text-slate-500 hover:text-slate-800"
                    >
                      Dejar en blanco
                    </button>
                  )}
                </div>
                <input
                  type="date"
                  value={form.fechaInspeccion}
                  onChange={(e) =>
                    setForm((prev) => ({ ...prev, fechaInspeccion: e.target.value }))
                  }
                  className="w-full rounded-md border border-slate-300 px-2.5 py-1.5 font-mono text-xs text-slate-900 focus:border-blue-800 focus:outline-none"
                />
              </div>
            </div>
          </section>

          {/* 06. Firmas Digitales de Conformidad (Sincronizadas en la Nube) */}
          <section className="space-y-3 rounded-lg border border-slate-200 bg-white p-4">
            <h3 className="border-b border-slate-200 pb-2 text-xs font-bold tracking-wide text-slate-900 uppercase">
              06. Firmas Digitales de Conformidad (Mundial / Nube)
            </h3>
            <RemoteSignaturesBar
              cloudActive={cloudActive}
              canWriteCloud={canWriteCloud}
              isLoading={remoteLoading}
              isSyncing={remoteSyncing}
              lastError={remoteLastError}
              remoteCount={Object.keys(remoteBySlot).length}
              localPendingCount={localPendingCount}
              onShareDocument={() => openShareModalFor()}
              onUploadLocalPending={() => {
                const items = (['contratista', 'pdvsa'] as const)
                  .filter((k) => Boolean(signatures[k]?.dataUrl) && !remoteBySlot[k])
                  .map((k) => {
                    const isCtr = k === 'contratista';
                    return {
                      docTitle: `Testigo Fotográfico Partida ${form.partidaCodigo || '—'} · Val. ${form.valuacionNumero} (${form.lugarActividad})`,
                      slotKey: k,
                      slotKind: 'approval' as const,
                      slotLabel: isCtr ? `Por: ${form.contratista}` : 'Por: PDVSA',
                      signerName: isCtr ? form.representanteContratista : form.solicitadoPor,
                      signerRole: isCtr ? 'Representante Contratista' : 'Inspector / Solicitado por PDVSA',
                      signerOrg: isCtr ? form.contratista : form.cliente,
                      record: signatures[k]!,
                    };
                  });
                void syncBatchToCloud(items).then((count) => {
                  if (count > 0) {
                    showToast('success', `${count} firma${count === 1 ? '' : 's'} sincronizada${count === 1 ? '' : 's'} en la nube.`);
                  }
                });
              }}
            />
            <ControlledSignatureStrip
              signatures={controlledSigItems}
              remoteSyncedIds={remoteSyncedIds}
              onSignClick={(slot) => {
                if (slot.id === 'contratista' || slot.id === 'pdvsa') {
                  openSignModalFor(slot.id);
                }
              }}
              onShareClick={(slot) => {
                if (slot.id === 'contratista' || slot.id === 'pdvsa') {
                  openShareModalFor(slot.id);
                }
              }}
              onClearClick={(slot) => {
                if (slot.id === 'contratista' || slot.id === 'pdvsa') {
                  clearSignatureSlot(slot.id);
                }
              }}
            />
          </section>
        </div>

        {/* RIGHT COLUMN: Real-Time Exact Sheet Preview (All Pages) */}
        <div className="xl:sticky xl:top-4 xl:col-span-7 print:static print:w-full">
          <div className="no-print mb-2 flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-xs text-slate-600">
            <span className="font-bold text-slate-800">
              Vista Previa en Tiempo Real ({pages.length}{' '}
              {pages.length === 1 ? 'Página' : 'Páginas'})
            </span>
            <span className="font-mono text-[11px] tabular-nums">
              {form.orientacionDocx === 'landscape'
                ? 'Carta Horizontal · Arial 8/9pt'
                : 'Carta Vertical · Arial 8/9pt'}
            </span>
          </div>

          <div className="space-y-4 overflow-x-auto rounded-lg border border-slate-300 bg-slate-200/70 p-3 sm:p-4 print:space-y-0 print:overflow-visible print:border-0 print:bg-white print:p-0">
            {pages.map((pageItem, pageIdx) => {
              const pForm = pageItem.form;
              const pPhotos = pageItem.photos;
              const pSigs = pageItem.signatures;
              const isPageActive = pageIdx === safeActiveIndex;
              const isPageComplete = isTestigoPageComplete(pageItem);
              const isNotLast = pageIdx < pages.length - 1;

              return (
                <div
                  key={pageItem.id}
                  className={isNotLast ? 'print:break-after-page' : ''}
                >
                  <div className="no-print mb-1.5 flex flex-wrap items-center justify-between gap-2 px-1 text-[11px]">
                    <div className="flex flex-wrap items-center gap-2 font-semibold text-slate-700">
                      <span className="font-mono font-bold text-slate-900">
                        PÁGINA {pageIdx + 1} DE {pages.length}
                      </span>
                      {pForm.partidaCodigo && (
                        <span className="font-mono text-slate-600">
                          · Partida {pForm.partidaCodigo}
                        </span>
                      )}
                      {isPageComplete ? (
                        <span className="inline-flex items-center gap-0.5 font-semibold text-emerald-700">
                          <Check className="h-3 w-3" /> Completa
                        </span>
                      ) : (
                        <span className="font-mono text-slate-500 tabular-nums">
                          · {countTestigoPagePhotos(pageItem)}/3 fotos
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-1.5">
                      {!isPageActive ? (
                        <button
                          type="button"
                          onClick={() => setActivePageIndex(pageIdx)}
                          className="rounded border border-slate-300 bg-white px-2 py-0.5 text-[10px] font-bold text-blue-900 hover:bg-blue-50"
                        >
                          Editar esta página
                        </button>
                      ) : (
                        <span className="text-[10px] font-bold text-blue-900 uppercase">
                          Editando ahora
                        </span>
                      )}
                      {pages.length > 1 && (
                        <button
                          type="button"
                          onClick={() => handleDeletePage(pageIdx)}
                          title={`Eliminar Página ${pageIdx + 1}`}
                          className="rounded border border-rose-200 bg-white p-0.5 text-rose-700 hover:bg-rose-50"
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      )}
                    </div>
                  </div>

                  <article
                    onClick={() => {
                      if (!isPageActive) setActivePageIndex(pageIdx);
                    }}
                    style={{ fontFamily: 'Arial, Helvetica, sans-serif' }}
                    className={`mx-auto bg-white px-3 py-4 text-black uppercase shadow-sm transition-shadow print:min-w-0 print:max-w-none print:p-0 print:shadow-none print:ring-0 ${
                      isPageActive ? 'ring-2 ring-blue-700/70' : 'cursor-pointer opacity-95 hover:opacity-100'
                    } ${
                      pForm.orientacionDocx === 'landscape'
                        ? 'min-w-[740px] max-w-[980px]'
                        : 'min-w-[600px] max-w-[760px]'
                    }`}
                  >
                    {/* 1. Top Header (Logos + Unbordered Right Labels with Bordered White Value Boxes) */}
                    <div className="grid grid-cols-12 items-end gap-2">
                      <div className="col-span-3 flex items-center justify-start pb-2">
                        <img
                          src={activeContratistaLogoUrl}
                          alt={pForm.contratista}
                          style={{
                            height: `${Math.round((56 * contratistaLogoScale) / 100)}px`,
                            maxWidth: `${Math.round((140 * contratistaLogoScale) / 100)}px`,
                          }}
                          className="w-auto object-contain"
                        />
                      </div>
                      <div className="col-span-5 flex items-start justify-center self-start pt-1">
                        <img
                          src={activePdvsaLogoUrl}
                          alt="PDVSA"
                          style={{
                            height: `${Math.round((48 * pdvsaLogoScale) / 100)}px`,
                            maxWidth: `${Math.round((190 * pdvsaLogoScale) / 100)}px`,
                          }}
                          className="w-auto object-contain"
                        />
                      </div>
                      <div className="col-span-4">
                        <table className="w-full border-collapse text-[9.5px] leading-tight">
                          <tbody>
                            <tr>
                              <td className="w-[52%] pr-1.5 py-[2px] text-right font-bold">
                                FECHA:
                              </td>
                              <td className="w-[48%] border-[1.5px] border-b border-black bg-white px-1.5 py-[2px] text-center font-bold tabular-nums">
                                {formatDateDdMmYyyy(pForm.fechaDocumento) || '\u00A0'}
                              </td>
                            </tr>
                            <tr>
                              <td className="pr-1.5 py-[2px] text-right font-bold">
                                VALUACIÓN N°:
                              </td>
                              <td className="border-x-[1.5px] border-y border-black bg-white px-1.5 py-[2px] text-center font-bold tabular-nums">
                                {pForm.valuacionNumero || '\u00A0'}
                              </td>
                            </tr>
                            <tr>
                              <td className="pr-1.5 py-[2px] text-right font-bold">
                                CONTRATO N°:
                              </td>
                              <td className="border-x-[1.5px] border-t border-b-[1.5px] border-black bg-white px-1.5 py-[2px] text-center font-bold tabular-nums">
                                {pForm.contratoNumero || '\u00A0'}
                              </td>
                            </tr>
                            <tr>
                              <td
                                colSpan={2}
                                className="pt-2 pb-0.5 text-center text-[9px] font-bold tracking-tight"
                              >
                                PERIODO DE VALUACIÓN
                              </td>
                            </tr>
                            <tr>
                              <td className="border-l-[1.5px] border-t-[1.5px] border-r border-b border-black bg-white px-1 py-[2px] text-center font-bold">
                                DESDE:
                              </td>
                              <td className="border-r-[1.5px] border-t-[1.5px] border-b border-black bg-white px-1 py-[2px] text-center tabular-nums">
                                {formatDateDdMmYy(pForm.periodoDesde) || '\u00A0'}
                              </td>
                            </tr>
                            <tr>
                              <td className="border-l-[1.5px] border-r border-t border-black bg-white px-1 py-[2px] text-center font-bold">
                                HASTA:
                              </td>
                              <td className="border-r-[1.5px] border-t border-black bg-white px-1 py-[2px] text-center tabular-nums">
                                {formatDateDdMmYy(pForm.periodoHasta) || '\u00A0'}
                              </td>
                            </tr>
                          </tbody>
                        </table>
                      </div>
                    </div>

                    {/* 2. Main Metadata Table (Pure White, Thick Outer Black Border, Flush with DESDE/HASTA) */}
                    <table className="w-full table-fixed border-collapse border-[1.5px] border-black bg-white text-[9.5px] leading-snug">
                      <colgroup>
                        <col style={{ width: '13%' }} />
                        <col style={{ width: '34%' }} />
                        <col style={{ width: '25%' }} />
                        <col style={{ width: '14%' }} />
                        <col style={{ width: '14%' }} />
                      </colgroup>
                      <tbody>
                        <tr>
                          <td className="border border-black px-1.5 py-[3px] text-right font-bold">
                            CONTRATISTA:
                          </td>
                          <td className="border border-black px-1.5 py-[3px] text-center font-bold">
                            {pForm.contratista}
                          </td>
                          <td
                            colSpan={3}
                            className="border border-black px-1.5 py-[3px] text-center font-bold"
                          >
                            RIF: {pForm.rifContratista}
                          </td>
                        </tr>
                        <tr>
                          <td className="border border-black px-1.5 py-[3px] text-right font-bold">
                            CLIENTE:
                          </td>
                          <td className="border border-black px-1.5 py-[3px] text-center font-bold">
                            {pForm.cliente}
                          </td>
                          <td className="border border-black px-1.5 py-[3px] text-center font-bold">
                            RIF.: {pForm.rifCliente}
                          </td>
                          <td className="border border-black px-1.5 py-[3px] text-right text-[8.5px] font-bold">
                            SOLICITADO POR:
                          </td>
                          <td className="border border-black px-1.5 py-[3px] font-bold">
                            {pForm.solicitadoPor}
                          </td>
                        </tr>
                        <tr>
                          <td className="border border-black px-1.5 py-1.5 text-right font-bold">
                            SERVICIO:
                          </td>
                          <td colSpan={2} className="border border-black px-1.5 py-1.5 text-[8.5px] leading-tight">
                            &ldquo;{String(pForm.servicio || '').replace(/^"+|"+$/g, '')}&rdquo;
                          </td>
                          <td className="border border-black px-1.5 py-1.5 text-[8.5px] font-bold leading-tight">
                            LUGAR DONDE SE EJECUTÓ LA ACTIVIDAD:
                          </td>
                          <td className="border border-black px-1.5 py-1.5 text-center text-[9.5px]">
                            {pForm.lugarActividad}
                          </td>
                        </tr>
                        <tr>
                          <td className="border border-black px-1.5 py-2 text-right text-[8.5px] font-bold leading-tight">
                            RESUMEN DE LA ACTIVIDAD EJECUTADA:
                          </td>
                          <td colSpan={4} className="border border-black px-2 py-2 text-[9px]">
                            {pForm.resumenActividad || '\u00A0'}
                          </td>
                        </tr>
                        <tr>
                          <td className="border border-black px-1.5 py-2 text-right text-[8.5px] font-bold leading-tight">
                            DESCRIPCION DE PARTIDA:
                          </td>
                          <td colSpan={3} className="border border-black px-2 py-2 text-center text-[9px]">
                            {pForm.partidaDescripcion || '\u00A0'}
                          </td>
                          <td className="border border-black px-1.5 py-1.5 text-center align-middle">
                            <div className="mb-1 text-[8.5px] font-bold">N° PARTIDA:</div>
                            <div className="hidden text-[10px] font-bold print:block">
                              {pForm.partidaCodigo || '—'}
                            </div>
                            <select
                              aria-label="Seleccionar N° de Partida"
                              value={pForm.partidaCodigo}
                              onClick={(e) => e.stopPropagation()}
                              onChange={(e) => {
                                if (e.target.value) handleSelectPartida(e.target.value, pageIdx);
                              }}
                              className="w-full cursor-pointer rounded border border-slate-300 bg-slate-50 px-1 py-0.5 text-center font-mono text-[10px] font-bold text-blue-950 focus:border-blue-800 focus:outline-none print:hidden"
                            >
                              <option value="">— Elegir —</option>
                              {activePartidasCatalog.map((p) => (
                                <option key={p.codigo} value={p.codigo}>
                                  {p.codigo}
                                </option>
                              ))}
                            </select>
                          </td>
                        </tr>
                      </tbody>
                    </table>

                    {/* 3. Plain Centered Heading + 3-Column Framed Photo Grid */}
                    <div className="pt-1.5 pb-0.5 text-center text-[10.5px] font-bold tracking-wide">
                      MEMORIA FOTOGRAFICA
                    </div>
                    <table className="mb-2.5 w-full table-fixed border-collapse border-[1.5px] border-black bg-white text-[10px]">
                      <tbody>
                        <tr>
                          <td className="w-1/3 border border-b-[1.5px] border-black bg-white px-2 py-[2px] text-center font-bold">
                            ANTES
                          </td>
                          <td className="w-1/3 border border-b-[1.5px] border-black bg-white px-2 py-[2px] text-center font-bold">
                            DURANTE
                          </td>
                          <td className="w-1/3 border border-b-[1.5px] border-black bg-white px-2 py-[2px] text-center font-bold">
                            DESPUES
                          </td>
                        </tr>
                        <tr>
                          {(['antes', 'durante', 'despues'] as PhotoSlotKey[]).map((slot) => {
                            const img = pPhotos[slot];
                            return (
                              <td
                                key={slot}
                                className="h-[250px] border border-black bg-white p-2 text-center align-middle"
                              >
                                {img ? (
                                  <img
                                    src={img.dataUrl}
                                    alt={slot}
                                    className="mx-auto max-h-[234px] max-w-full border border-black object-contain"
                                  />
                                ) : (
                                  <span className="text-[9.5px] text-slate-300">
                                    SIN FOTO
                                  </span>
                                )}
                              </td>
                            );
                          })}
                        </tr>
                      </tbody>
                    </table>

                    {/* 4. Full-Width Bottom Signatures Block (37.5% Contractor / 62.5% PDVSA) */}
                    <table className="w-full table-fixed border-collapse border-[1.5px] border-black bg-white text-[9.5px]">
                      <colgroup>
                        <col style={{ width: '37.5%' }} />
                        <col style={{ width: '62.5%' }} />
                      </colgroup>
                      <tbody>
                        <tr>
                          <td className="border-[1.5px] border-black bg-white px-2 py-[2px] text-center font-bold">
                            Por: {pForm.contratista}
                          </td>
                          <td className="border-[1.5px] border-black bg-white px-2 py-[2px] text-center font-bold">
                            Por: PDVSA
                          </td>
                        </tr>
                        <tr>
                          <td className="h-[88px] border-[1.5px] border-black px-2 py-1 align-top">
                            <div className="flex h-full flex-col justify-between">
                              <div className="flex items-center justify-between gap-1">
                                <div className="pl-2 pt-0.5 text-[9.5px]">
                                  {pForm.representanteContratista || '\u00A0'}
                                </div>
                                <div className="flex items-center gap-1 print:hidden">
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      openSignModalFor('contratista', pageIdx);
                                    }}
                                    className="inline-flex items-center gap-0.5 rounded border border-slate-300 bg-slate-50 px-1.5 py-0.5 text-[9px] font-bold text-blue-900 hover:bg-blue-50"
                                    title="Firmar Contratista"
                                  >
                                    <PenTool className="h-2.5 w-2.5" />
                                    {pSigs.contratista ? 'Cambiar' : 'Firmar'}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      openShareModalFor('contratista', pageIdx);
                                    }}
                                    className="inline-flex items-center rounded border border-slate-300 bg-slate-50 p-0.5 text-slate-700 hover:bg-slate-100"
                                    title="Mostrar código QR para firma"
                                  >
                                    <Share2 className="h-2.5 w-2.5" />
                                  </button>
                                  {pSigs.contratista && (
                                    <button
                                      type="button"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        clearSignatureSlot('contratista', pageIdx);
                                      }}
                                      className="inline-flex items-center rounded border border-rose-200 bg-rose-50 p-0.5 text-rose-700 hover:bg-rose-100"
                                      title="Borrar firma"
                                    >
                                      <Trash2 className="h-2.5 w-2.5" />
                                    </button>
                                  )}
                                </div>
                              </div>
                              {pSigs.contratista?.dataUrl && (
                                <div className="my-0.5 flex items-center justify-center">
                                  <img
                                    src={pSigs.contratista.dataUrl}
                                    alt="Firma Contratista"
                                    className="max-h-[40px] max-w-[90%] object-contain"
                                  />
                                </div>
                              )}
                              <div className="text-[9px] font-bold">
                                FECHA ENTREGA:{' '}
                                {formatDateDdMmYyyy(pForm.fechaEntrega)}
                              </div>
                            </div>
                          </td>
                          <td className="h-[88px] border-[1.5px] border-black px-2 py-1 align-top">
                            <div className="flex h-full flex-col justify-between">
                              <div className="flex items-center justify-between gap-1">
                                <div className="pl-6 pt-0.5 text-[9.5px]">
                                  {pForm.solicitadoPor || '\u00A0'}
                                </div>
                                <div className="flex items-center gap-1 print:hidden">
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      openSignModalFor('pdvsa', pageIdx);
                                    }}
                                    className="inline-flex items-center gap-0.5 rounded border border-slate-300 bg-slate-50 px-1.5 py-0.5 text-[9px] font-bold text-blue-900 hover:bg-blue-50"
                                    title="Firmar PDVSA"
                                  >
                                    <PenTool className="h-2.5 w-2.5" />
                                    {pSigs.pdvsa ? 'Cambiar' : 'Firmar'}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      openShareModalFor('pdvsa', pageIdx);
                                    }}
                                    className="inline-flex items-center rounded border border-slate-300 bg-slate-50 p-0.5 text-slate-700 hover:bg-slate-100"
                                    title="Mostrar código QR para firma PDVSA"
                                  >
                                    <Share2 className="h-2.5 w-2.5" />
                                  </button>
                                  {pSigs.pdvsa && (
                                    <button
                                      type="button"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        clearSignatureSlot('pdvsa', pageIdx);
                                      }}
                                      className="inline-flex items-center rounded border border-rose-200 bg-rose-50 p-0.5 text-rose-700 hover:bg-rose-100"
                                      title="Borrar firma PDVSA"
                                    >
                                      <Trash2 className="h-2.5 w-2.5" />
                                    </button>
                                  )}
                                </div>
                              </div>
                              {pSigs.pdvsa?.dataUrl && (
                                <div className="my-0.5 flex items-center justify-center">
                                  <img
                                    src={pSigs.pdvsa.dataUrl}
                                    alt="Firma PDVSA"
                                    className="max-h-[40px] max-w-[90%] object-contain"
                                  />
                                </div>
                              )}
                              <div className="text-[9px] font-bold">
                                FECHA DE INSPECCION:{' '}
                                {formatDateDdMmYyyy(pForm.fechaInspeccion)}
                              </div>
                            </div>
                          </td>
                        </tr>
                      </tbody>
                    </table>
                  </article>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Digital Signature Pad Modal */}
      <SignaturePadModal
        target={sigTarget}
        onClose={() => setSigTarget(null)}
        onSave={(sig) => {
          if (!sigTarget) return;
          const slotKey = sigTarget.id as 'contratista' | 'pdvsa';
          const isCtr = slotKey === 'contratista';
          setSignatures((prev) => ({ ...prev, [slotKey]: sig }));
          void saveSignatureToCloud({
            docTitle: `Testigo Fotográfico Partida ${form.partidaCodigo || '—'} · Val. ${form.valuacionNumero} (${form.lugarActividad})`,
            slotKey,
            slotKind: 'approval',
            slotLabel: isCtr ? `Por: ${form.contratista}` : 'Por: PDVSA',
            signerName: isCtr ? form.representanteContratista : form.solicitadoPor,
            signerRole: isCtr ? 'Representante Contratista' : 'Inspector / Solicitado por PDVSA',
            signerOrg: isCtr ? form.contratista : form.cliente,
            record: sig,
          });
          setSigTarget(null);
          showToast('success', 'Firma digital guardada y sincronizada en la nube.');
        }}
        onClear={() => {
          if (!sigTarget) return;
          const slotKey = sigTarget.id as 'contratista' | 'pdvsa';
          clearSignatureSlot(slotKey);
          setSigTarget(null);
        }}
      />

      {/* Remote Share Modal (Link / QR / WhatsApp) */}
      <RemoteSignShareModal
        target={shareTarget}
        onClose={() => setShareTarget(null)}
      />
    </div>
  );
}
