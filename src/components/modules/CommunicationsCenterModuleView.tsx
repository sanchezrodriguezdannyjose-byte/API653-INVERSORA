import { FormEvent, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import QRCode from 'qrcode';
import {
  AtSign,
  Camera,
  CameraOff,
  Check,
  Copy,
  CornerUpLeft,
  ExternalLink,
  Hash,
  LayoutGrid,
  Lock,
  Maximize2,
  MessageSquare,
  Mic,
  MicOff,
  Minimize2,
  MonitorUp,
  PhoneCall,
  PhoneOff,
  Plus,
  QrCode,
  Radio,
  RectangleHorizontal,
  RefreshCw,
  Send,
  SlidersHorizontal,
  UserCheck,
  UserPlus,
  Users,
  Video,
  Volume2,
  X,
} from 'lucide-react';
import { INSTITUTIONAL_META, TankId, WorkOrder, WORK_ORDERS } from '../../data/activitiesData';
import { useSgmWorkspace } from '../../context/SgmWorkspaceContext';

interface CommMessageReply {
  id: string;
  senderName: string;
  textSnippet: string;
}

interface CommMessage {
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

interface CommParticipant {
  clientId: string;
  roomId: string;
  roomTitle?: string;
  userName: string;
  role: string;
  statusText?: string;
  deviceType: 'Móvil' | 'Escritorio';
  inVideoCall: boolean;
  micMuted?: boolean;
  camOff?: boolean;
  joinedAtIso: string;
}

interface CommRoomSummary {
  id: string;
  title: string;
  subtitle: string;
  jitsiRoomName: string;
  isDirect?: boolean;
  onlineCount: number;
  messageCount: number;
}

export interface CommPersonnelOption {
  id: string;
  name: string;
  role: string;
}

interface CommunicationsCenterModuleViewProps {
  activeUserName: string;
  activeUserRole: string;
  personnelDirectory?: CommPersonnelOption[];
  workOrders?: WorkOrder[];
  onSelectWorkOrder?: (wo: WorkOrder) => void;
}

type VideoMode = 'webrtc_p2p' | 'jitsi';
type VideoQualityPreset = 'mobile_480p' | 'hd_720p';
type StageLayout = 'grid' | 'spotlight';
type ForumTab = 'forum' | 'rooms' | 'people';
type MobilePane = 'split' | 'video' | 'forum' | 'directory';

interface VideoEngineConfig {
  engine: VideoMode;
  qualityPreset: VideoQualityPreset;
  defaultFacing: 'user' | 'environment';
  joinAudioMuted: boolean;
  joinVideoMuted: boolean;
  customJitsiSlug: string;
}

interface SavedCommProfile {
  userName: string;
  role: string;
  statusText: string;
  confirmed: boolean;
}

const CLIENT_ID_STORAGE_KEY = 'sgm_comm_client_id_v1';
const PROFILE_STORAGE_KEY = 'sgm_comm_profile_v1';
const VIDEO_CONFIG_STORAGE_KEY = 'sgm_comm_video_config_v1';
const REACTION_OPTIONS = ['👍', '✅', '⚠️', '👀'] as const;
const STATUS_OPTIONS = [
  'Disponible',
  'En Campo / Tanque',
  'Supervisión SIAHO',
  'En Oficina / Sala',
  'En Pausa',
] as const;

const ROLE_QUICK_OPTIONS = [
  'Residente / Coordinador',
  'Supervisor de Campo',
  'Inspector QA/QC',
  'Supervisor SIAHO',
  'Representante PDVSA',
  'Soldador / Armador',
  'Operador / Logística',
  'Participante Invitado',
] as const;

function getOrCreateStableClientId(): string {
  if (typeof window === 'undefined') return 'cli-ssr';
  try {
    const existing = window.sessionStorage.getItem(CLIENT_ID_STORAGE_KEY);
    if (existing) return existing;
    const generated = `cli-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
    window.sessionStorage.setItem(CLIENT_ID_STORAGE_KEY, generated);
    return generated;
  } catch {
    return `cli-${Date.now().toString(36)}`;
  }
}

function detectDeviceType(): 'Móvil' | 'Escritorio' {
  if (typeof navigator === 'undefined') return 'Escritorio';
  return /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent)
    ? 'Móvil'
    : 'Escritorio';
}

function loadSavedCommProfile(
  fallbackName: string,
  fallbackRole: string
): SavedCommProfile {
  if (typeof window === 'undefined') {
    return {
      userName: fallbackName || 'Participante Invitado',
      role: fallbackRole || 'Cuadrilla',
      statusText: 'Disponible',
      confirmed: false,
    };
  }
  try {
    const raw = window.localStorage.getItem(PROFILE_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<SavedCommProfile>;
      if (parsed && typeof parsed.userName === 'string' && parsed.userName.trim()) {
        return {
          userName: parsed.userName.trim().slice(0, 64),
          role:
            typeof parsed.role === 'string' && parsed.role.trim()
              ? parsed.role.trim().slice(0, 48)
              : fallbackRole || 'Cuadrilla',
          statusText:
            typeof parsed.statusText === 'string' && parsed.statusText.trim()
              ? parsed.statusText.trim().slice(0, 40)
              : 'Disponible',
          confirmed: Boolean(parsed.confirmed),
        };
      }
    }
  } catch {
    // Ignore storage read errors
  }

  return {
    userName: fallbackName || 'Participante Invitado',
    role: fallbackRole || 'Cuadrilla',
    statusText: 'Disponible',
    confirmed: false,
  };
}

function loadSavedVideoConfig(isMobile: boolean): VideoEngineConfig {
  const defaults: VideoEngineConfig = {
    engine: 'webrtc_p2p',
    qualityPreset: isMobile ? 'mobile_480p' : 'hd_720p',
    defaultFacing: 'user',
    joinAudioMuted: false,
    joinVideoMuted: false,
    customJitsiSlug: '',
  };
  if (typeof window === 'undefined') return defaults;
  try {
    const raw = window.localStorage.getItem(VIDEO_CONFIG_STORAGE_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw) as Partial<VideoEngineConfig>;
    return {
      engine: parsed.engine === 'jitsi' ? 'jitsi' : 'webrtc_p2p',
      qualityPreset:
        parsed.qualityPreset === 'hd_720p' || parsed.qualityPreset === 'mobile_480p'
          ? parsed.qualityPreset
          : defaults.qualityPreset,
      defaultFacing: parsed.defaultFacing === 'environment' ? 'environment' : 'user',
      joinAudioMuted: Boolean(parsed.joinAudioMuted),
      joinVideoMuted: Boolean(parsed.joinVideoMuted),
      customJitsiSlug:
        typeof parsed.customJitsiSlug === 'string'
          ? parsed.customJitsiSlug.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64)
          : '',
    };
  } catch {
    return defaults;
  }
}

function getAvatarTone(name: string): string {
  const palette = [
    'bg-sky-700 text-white',
    'bg-emerald-700 text-white',
    'bg-amber-600 text-white',
    'bg-indigo-700 text-white',
    'bg-teal-700 text-white',
    'bg-slate-700 text-white',
  ];
  let hash = 0;
  for (let i = 0; i < name.length; i += 1) {
    hash = (hash * 31 + name.charCodeAt(i)) | 0;
  }
  return palette[Math.abs(hash) % palette.length];
}

function getInitials(name: string): string {
  const parts = name
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return 'U';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

function formatDuration(totalSeconds: number): string {
  const hrs = Math.floor(totalSeconds / 3600);
  const mins = Math.floor((totalSeconds % 3600) / 60);
  const secs = totalSeconds % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  return hrs > 0 ? `${pad(hrs)}:${pad(mins)}:${pad(secs)}` : `${pad(mins)}:${pad(secs)}`;
}

function renderMessageText(text: string, mentions: string[] | undefined, isMineLightText: boolean) {
  if (!mentions || mentions.length === 0) {
    return text;
  }
  const escaped = mentions
    .map((m) => `@${m}`.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
    .sort((a, b) => b.length - a.length);
  if (escaped.length === 0) return text;
  const regex = new RegExp(`(${escaped.join('|')})`, 'gi');
  const segments = text.split(regex);
  return segments.map((part, idx) => {
    const isMention =
      part.startsWith('@') && mentions.some((m) => part.toLowerCase() === `@${m}`.toLowerCase());
    if (!isMention) return <span key={idx}>{part}</span>;
    return (
      <span
        key={idx}
        className={`rounded px-1 py-0.5 font-semibold ${
          isMineLightText
            ? 'bg-sky-900/60 text-amber-200'
            : 'bg-sky-100 text-sky-900'
        }`}
      >
        {part}
      </span>
    );
  });
}

function useSpeakingDetector(stream: MediaStream | null, muted: boolean): boolean {
  const [speaking, setSpeaking] = useState(false);

  useEffect(() => {
    if (!stream || muted || stream.getAudioTracks().length === 0) {
      setSpeaking(false);
      return;
    }

    const AudioCtx =
      typeof window !== 'undefined'
        ? window.AudioContext ||
          (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
        : undefined;
    if (!AudioCtx) return;

    let ctx: AudioContext | null = null;
    let timer: number | null = null;
    let source: MediaStreamAudioSourceNode | null = null;

    try {
      ctx = new AudioCtx();
      source = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 256;
      source.connect(analyser);
      const data = new Uint8Array(analyser.frequencyBinCount);

      timer = window.setInterval(() => {
        analyser.getByteFrequencyData(data);
        let sum = 0;
        for (let i = 0; i < data.length; i += 1) {
          sum += data[i];
        }
        const avg = sum / data.length;
        setSpeaking(avg > 14);
      }, 160);
    } catch {
      // Ignore AudioContext restrictions if not yet resumed
    }

    return () => {
      if (timer) window.clearInterval(timer);
      try {
        source?.disconnect();
      } catch {
        // Ignore disconnect error
      }
      if (ctx && ctx.state !== 'closed') {
        void ctx.close().catch(() => {});
      }
      setSpeaking(false);
    };
  }, [stream, muted]);

  return speaking;
}

export function CommunicationsCenterModuleView({
  activeUserName,
  activeUserRole,
  personnelDirectory = [],
  workOrders = WORK_ORDERS,
  onSelectWorkOrder,
}: CommunicationsCenterModuleViewProps) {
  const { commRoomId, setCommRoomId } = useSgmWorkspace();
  const stableClientId = useMemo(getOrCreateStableClientId, []);
  const deviceType = useMemo(detectDeviceType, []);

  const initialProfile = useMemo(
    () => loadSavedCommProfile(activeUserName, activeUserRole),
    [activeUserName, activeUserRole]
  );

  const [displayName, setDisplayName] = useState<string>(initialProfile.userName);
  const [roleLabel, setRoleLabel] = useState<string>(initialProfile.role);
  const [statusText, setStatusText] = useState<string>(initialProfile.statusText);
  const [identityConfirmed, setIdentityConfirmed] = useState<boolean>(initialProfile.confirmed);

  // Entry / Switch Identity modal state
  const [entryModalOpen, setEntryModalOpen] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    const params = new URLSearchParams(window.location.search);
    const hasInviteRoom = Boolean(params.get('room') || params.get('commRoom'));
    return hasInviteRoom && !initialProfile.confirmed;
  });
  const [entryNameInput, setEntryNameInput] = useState<string>(initialProfile.userName);
  const [entryRoleInput, setEntryRoleInput] = useState<string>(initialProfile.role);
  const [entryStatusInput, setEntryStatusInput] = useState<string>(initialProfile.statusText);
  const [entrySearch, setEntrySearch] = useState<string>('');

  const [rooms, setRooms] = useState<CommRoomSummary[]>([
    {
      id: 'general-campana',
      title: 'Sala General Campaña API 653',
      subtitle: 'Coordinación integral Planta Guatire (T-23-01 a T-23-08)',
      jitsiRoomName: 'SGMAPI653Inversorageneralcampana',
      onlineCount: 0,
      messageCount: 0,
    },
    {
      id: 'cuadrilla-diesel-01-02',
      title: 'Cuadrilla Diésel (T-23-01 / T-23-02)',
      subtitle: 'Frente techos cónicos Diésel, permisos SIAHO y soldadura',
      jitsiRoomName: 'SGMAPI653Inversoracuadrilladiesel0102',
      onlineCount: 0,
      messageCount: 0,
    },
    {
      id: 'cuadrilla-gasolina-03-05',
      title: 'Cuadrilla Gasolina A (T-23-03 / T-23-04 / T-23-05)',
      subtitle: 'Frente techos flotantes, sellos, inspección END y recubrimientos',
      jitsiRoomName: 'SGMAPI653Inversoracuadrillagasolina0305',
      onlineCount: 0,
      messageCount: 0,
    },
    {
      id: 'cuadrilla-gasolina-06-07-08',
      title: 'Cuadrilla Gasolina B & Recup. (T-23-06 a T-23-08)',
      subtitle: 'Frente flotantes, tanque recuperación, fondo anular y pruebas',
      jitsiRoomName: 'SGMAPI653Inversoracuadrillagasolina060708',
      onlineCount: 0,
      messageCount: 0,
    },
    {
      id: 'siaho-qaqc',
      title: 'Supervisión SIAHO & QA/QC',
      subtitle: 'Permisos IR-S, atmósferas, LOTO, MTR 3.1 y liberación FME',
      jitsiRoomName: 'SGMAPI653Inversorasiahoqaqc',
      onlineCount: 0,
      messageCount: 0,
    },
  ]);

  const [activeRoomTitle, setActiveRoomTitle] = useState('Sala General Campaña API 653');
  const [activeRoomSubtitle, setActiveRoomSubtitle] = useState(
    'Coordinación integral Planta Guatire (T-23-01 a T-23-08)'
  );
  const [activeRoomIsDirect, setActiveRoomIsDirect] = useState(false);
  const [jitsiRoomSlug, setJitsiRoomSlug] = useState('SGMAPI653Inversorageneralcampana');
  const [messages, setMessages] = useState<CommMessage[]>([]);
  const [participants, setParticipants] = useState<CommParticipant[]>([]);
  const [globalParticipants, setGlobalParticipants] = useState<CommParticipant[]>([]);
  const [wsStatus, setWsStatus] = useState<'connecting' | 'connected' | 'http_fallback'>(
    'connecting'
  );

  // Typing, unread, and cross-room notifications
  const [typingPeers, setTypingPeers] = useState<Record<string, { userName: string; ts: number }>>(
    {}
  );
  const [unreadByRoom, setUnreadByRoom] = useState<Record<string, number>>({});
  const [activityNotice, setActivityNotice] = useState<{
    roomId: string;
    roomTitle: string;
    senderName: string;
    textSnippet: string;
    isMentionOrDm: boolean;
  } | null>(null);

  // Integrated Forum & Video Studio UI states
  const [forumTab, setForumTab] = useState<ForumTab>('forum');
  const [mobilePane, setMobilePane] = useState<MobilePane>('split');
  const [stageLayout, setStageLayout] = useState<StageLayout>('grid');
  const [spotlightPeerId, setSpotlightPeerId] = useState<string | null>(null);
  const [theaterExpanded, setTheaterExpanded] = useState(false);

  // Composer state
  const [draftText, setDraftText] = useState('');
  const [draftOtRef, setDraftOtRef] = useState('');
  const [draftTankRef, setDraftTankRef] = useState<TankId | ''>('');
  const [replyTarget, setReplyTarget] = useState<CommMessageReply | null>(null);
  const [showMentionPicker, setShowMentionPicker] = useState(false);
  const [highlightedMsgId, setHighlightedMsgId] = useState<string | null>(null);

  // Create room state
  const [newRoomTitle, setNewRoomTitle] = useState('');
  const [newRoomSubtitle, setNewRoomSubtitle] = useState('');
  const [showNewRoomBox, setShowNewRoomBox] = useState(false);

  // Video call & persisted engine configuration state
  const initialVideoConfig = useMemo(
    () => loadSavedVideoConfig(deviceType === 'Móvil'),
    [deviceType]
  );
  const [videoActive, setVideoActive] = useState(false);
  const [videoMode, setVideoMode] = useState<VideoMode>(initialVideoConfig.engine);
  const [videoQualityPreset, setVideoQualityPreset] = useState<VideoQualityPreset>(
    initialVideoConfig.qualityPreset
  );
  const [videoConfigOpen, setVideoConfigOpen] = useState(false);
  const [customJitsiSlug, setCustomJitsiSlug] = useState(initialVideoConfig.customJitsiSlug);
  const [callSeconds, setCallSeconds] = useState(0);
  const [jitsiStartAudioMuted, setJitsiStartAudioMuted] = useState(
    initialVideoConfig.joinAudioMuted
  );
  const [jitsiStartVideoMuted, setJitsiStartVideoMuted] = useState(
    initialVideoConfig.joinVideoMuted
  );

  // Native P2P WebRTC refs & state
  const localStreamRef = useRef<MediaStream | null>(null);
  const [localStreamState, setLocalStreamState] = useState<MediaStream | null>(null);
  const peerConnsRef = useRef<Map<string, RTCPeerConnection>>(new Map());
  const [remoteStreams, setRemoteStreams] = useState<
    Array<{ peerId: string; userName: string; stream: MediaStream }>
  >([]);
  const [micMuted, setMicMuted] = useState(false);
  const [camOff, setCamOff] = useState(false);
  const [screenSharing, setScreenSharing] = useState(false);
  const [facingMode, setFacingMode] = useState<'user' | 'environment'>(
    initialVideoConfig.defaultFacing
  );
  const [p2pError, setP2pError] = useState<string | null>(null);

  // QR Invite modal state
  const [qrModalOpen, setQrModalOpen] = useState(false);
  const [qrDataUrl, setQrDataUrl] = useState('');
  const [copiedLink, setCopiedLink] = useState(false);
  const [copiedHeaderLink, setCopiedHeaderLink] = useState(false);

  const wsRef = useRef<WebSocket | null>(null);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const composerInputRef = useRef<HTMLInputElement | null>(null);
  const typingLastSentRef = useRef<number>(0);
  const typingStopTimerRef = useRef<number | null>(null);

  const profileRef = useRef({
    displayName,
    roleLabel,
    statusText,
    videoActive,
    micMuted,
    camOff,
  });
  profileRef.current = { displayName, roleLabel, statusText, videoActive, micMuted, camOff };

  const commRoomIdRef = useRef(commRoomId);
  commRoomIdRef.current = commRoomId;

  const scrollToBottom = useCallback(() => {
    window.requestAnimationFrame(() => {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    });
  }, []);

  useEffect(() => {
    scrollToBottom();
  }, [messages.length, scrollToBottom]);

  // Call duration timer
  useEffect(() => {
    if (!videoActive) {
      setCallSeconds(0);
      return;
    }
    const timer = window.setInterval(() => {
      setCallSeconds((prev) => prev + 1);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [videoActive]);

  // Clear unread badge when entering a room
  useEffect(() => {
    setUnreadByRoom((prev) => {
      if (!prev[commRoomId]) return prev;
      const next = { ...prev };
      delete next[commRoomId];
      return next;
    });
    setTypingPeers({});
    setReplyTarget(null);
    setSpotlightPeerId(null);
  }, [commRoomId]);

  // Prune stale typing indicators older than 4.5s
  useEffect(() => {
    const timer = window.setInterval(() => {
      const cutoff = Date.now() - 4500;
      setTypingPeers((prev) => {
        const keys = Object.keys(prev);
        if (keys.length === 0) return prev;
        let changed = false;
        const next: Record<string, { userName: string; ts: number }> = {};
        keys.forEach((k) => {
          if (prev[k].ts > cutoff) {
            next[k] = prev[k];
          } else {
            changed = true;
          }
        });
        return changed ? next : prev;
      });
    }, 1500);
    return () => window.clearInterval(timer);
  }, []);

  const persistProfile = useCallback((next: SavedCommProfile) => {
    try {
      window.localStorage.setItem(PROFILE_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage errors
    }
  }, []);

  useEffect(() => {
    try {
      const cfg: VideoEngineConfig = {
        engine: videoMode,
        qualityPreset: videoQualityPreset,
        defaultFacing: facingMode,
        joinAudioMuted: jitsiStartAudioMuted,
        joinVideoMuted: jitsiStartVideoMuted,
        customJitsiSlug,
      };
      window.localStorage.setItem(VIDEO_CONFIG_STORAGE_KEY, JSON.stringify(cfg));
    } catch {
      // Ignore storage errors
    }
  }, [
    customJitsiSlug,
    facingMode,
    jitsiStartAudioMuted,
    jitsiStartVideoMuted,
    videoMode,
    videoQualityPreset,
  ]);

  const syncRoomHttp = useCallback(
    async (roomId: string, withHeartbeat: boolean) => {
      try {
        const snap = profileRef.current;
        if (withHeartbeat) {
          const hbRes = await fetch(
            `/api/comm/rooms/${encodeURIComponent(roomId)}/heartbeat`,
            {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                clientId: stableClientId,
                userName: snap.displayName,
                role: snap.roleLabel,
                statusText: snap.statusText,
                deviceType,
                inVideoCall: snap.videoActive,
                micMuted: snap.micMuted,
                camOff: snap.camOff,
              }),
            }
          );
          if (hbRes.ok) {
            const dJson = (await hbRes.json()) as {
              ok?: boolean;
              room?: {
                id: string;
                title: string;
                subtitle?: string;
                jitsiRoomName: string;
                isDirect?: boolean;
                messages: CommMessage[];
              };
              participants?: CommParticipant[];
              globalParticipants?: CommParticipant[];
              rooms?: CommRoomSummary[];
            };
            if (dJson.ok) {
              if (dJson.room) {
                setActiveRoomTitle(dJson.room.title);
                setActiveRoomSubtitle(dJson.room.subtitle || '');
                setActiveRoomIsDirect(Boolean(dJson.room.isDirect));
                setJitsiRoomSlug(dJson.room.jitsiRoomName);
                setMessages(dJson.room.messages);
              }
              if (Array.isArray(dJson.participants)) {
                setParticipants(dJson.participants);
              }
              if (Array.isArray(dJson.globalParticipants)) {
                setGlobalParticipants(dJson.globalParticipants);
              }
              if (Array.isArray(dJson.rooms)) {
                setRooms(dJson.rooms);
              }
            }
          }
          return;
        }

        const [roomsRes, detailRes] = await Promise.all([
          fetch('/api/comm/rooms'),
          fetch(`/api/comm/rooms/${encodeURIComponent(roomId)}`),
        ]);
        if (roomsRes.ok) {
          const rJson = (await roomsRes.json()) as {
            ok?: boolean;
            rooms?: CommRoomSummary[];
            globalParticipants?: CommParticipant[];
          };
          if (rJson.ok) {
            if (Array.isArray(rJson.rooms)) setRooms(rJson.rooms);
            if (Array.isArray(rJson.globalParticipants)) {
              setGlobalParticipants(rJson.globalParticipants);
            }
          }
        }
        if (detailRes.ok) {
          const dJson = (await detailRes.json()) as {
            ok?: boolean;
            room?: {
              id: string;
              title: string;
              subtitle?: string;
              jitsiRoomName: string;
              isDirect?: boolean;
              messages: CommMessage[];
            };
            participants?: CommParticipant[];
            globalParticipants?: CommParticipant[];
          };
          if (dJson.ok && dJson.room) {
            setActiveRoomTitle(dJson.room.title);
            setActiveRoomSubtitle(dJson.room.subtitle || '');
            setActiveRoomIsDirect(Boolean(dJson.room.isDirect));
            setJitsiRoomSlug(dJson.room.jitsiRoomName);
            setMessages(dJson.room.messages);
            if (Array.isArray(dJson.participants)) {
              setParticipants(dJson.participants);
            }
            if (Array.isArray(dJson.globalParticipants)) {
              setGlobalParticipants(dJson.globalParticipants);
            }
          }
        }
      } catch {
        // Ignore transient network errors
      }
    },
    [deviceType, stableClientId]
  );

  const sendWsPayload = useCallback((payload: unknown) => {
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify(payload));
    }
  }, []);

  // Push live profile updates over WS without reconnecting socket
  useEffect(() => {
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      wsRef.current.send(
        JSON.stringify({
          type: 'profile:update',
          userName: displayName,
          role: roleLabel,
          statusText,
        })
      );
    }
  }, [displayName, roleLabel, statusText]);

  const createPeerConnection = useCallback(
    (peerId: string, peerName: string, isInitiator: boolean) => {
      const existing = peerConnsRef.current.get(peerId);
      if (existing) return existing;

      const pc = new RTCPeerConnection({
        iceServers: [
          { urls: 'stun:stun.l.google.com:19302' },
          { urls: 'stun:stun1.l.google.com:19302' },
        ],
      });

      if (localStreamRef.current) {
        localStreamRef.current.getTracks().forEach((track) => {
          pc.addTrack(track, localStreamRef.current!);
        });
      }

      pc.onicecandidate = (ev) => {
        if (ev.candidate) {
          sendWsPayload({
            type: 'webrtc:signal',
            targetClientId: peerId,
            signal: { kind: 'ice-candidate', candidate: ev.candidate },
          });
        }
      };

      pc.ontrack = (ev) => {
        const stream = ev.streams[0] || new MediaStream([ev.track]);
        setRemoteStreams((prev) => {
          const filtered = prev.filter((p) => p.peerId !== peerId);
          return [...filtered, { peerId, userName: peerName, stream }];
        });
      };

      pc.onconnectionstatechange = () => {
        if (pc.connectionState === 'failed' || pc.connectionState === 'closed') {
          peerConnsRef.current.delete(peerId);
          setRemoteStreams((prev) => prev.filter((p) => p.peerId !== peerId));
        }
      };

      peerConnsRef.current.set(peerId, pc);

      if (isInitiator) {
        void pc
          .createOffer()
          .then((offer) => pc.setLocalDescription(offer).then(() => offer))
          .then((offer) => {
            sendWsPayload({
              type: 'webrtc:signal',
              targetClientId: peerId,
              signal: { kind: 'offer', sdp: offer },
            });
          })
          .catch(() => {});
      }

      return pc;
    },
    [sendWsPayload]
  );

  // Reconcile WebRTC peers deterministically whenever participants join/leave call
  useEffect(() => {
    if (!videoActive || videoMode !== 'webrtc_p2p' || !localStreamRef.current) return;

    const activeCallPeerIds = new Set(
      participants
        .filter((p) => p.clientId !== stableClientId && p.inVideoCall)
        .map((p) => p.clientId)
    );

    // Close peer connections for peers who left or stopped media
    peerConnsRef.current.forEach((pc, peerId) => {
      if (!activeCallPeerIds.has(peerId)) {
        pc.close();
        peerConnsRef.current.delete(peerId);
        setRemoteStreams((prev) => prev.filter((rs) => rs.peerId !== peerId));
      }
    });

    // Deterministic lexicographical initiator avoids simultaneous offer glare
    participants
      .filter((p) => p.clientId !== stableClientId && p.inVideoCall)
      .forEach((peer) => {
        if (!peerConnsRef.current.has(peer.clientId) && stableClientId < peer.clientId) {
          createPeerConnection(peer.clientId, peer.userName, true);
        }
      });
  }, [createPeerConnection, participants, stableClientId, videoActive, videoMode]);

  // Connect WebSocket with auto-reconnect (stable lifecycle across name/video edits)
  useEffect(() => {
    let closedByUnmount = false;
    let reconnectTimer: number | null = null;
    let pollTimer: number | null = null;

    void syncRoomHttp(commRoomId, false);

    const connect = () => {
      if (closedByUnmount || typeof window === 'undefined') return;
      setWsStatus('connecting');
      const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const wsUrl = `${proto}//${window.location.host}/ws/comm-hub`;

      try {
        const ws = new WebSocket(wsUrl);
        wsRef.current = ws;

        ws.onopen = () => {
          setWsStatus('connected');
          const snap = profileRef.current;
          ws.send(
            JSON.stringify({
              type: 'room:join',
              roomId: commRoomId,
              clientId: stableClientId,
              userName: snap.displayName,
              role: snap.roleLabel,
              statusText: snap.statusText,
              deviceType,
              inVideoCall: snap.videoActive,
              micMuted: snap.micMuted,
              camOff: snap.camOff,
            })
          );
        };

        ws.onmessage = (event) => {
          try {
            const payload = JSON.parse(String(event.data)) as Record<string, unknown>;
            if (payload.type === 'room:state') {
              const room = payload.room as {
                id: string;
                title: string;
                subtitle?: string;
                jitsiRoomName: string;
                isDirect?: boolean;
                messages: CommMessage[];
              };
              if (room) {
                setActiveRoomTitle(room.title);
                setActiveRoomSubtitle(room.subtitle || '');
                setActiveRoomIsDirect(Boolean(room.isDirect));
                setJitsiRoomSlug(room.jitsiRoomName);
                setMessages(room.messages ?? []);
              }
              if (Array.isArray(payload.participants)) {
                setParticipants(payload.participants as CommParticipant[]);
              }
              if (Array.isArray(payload.globalParticipants)) {
                setGlobalParticipants(payload.globalParticipants as CommParticipant[]);
              }
              if (Array.isArray(payload.rooms)) {
                setRooms(payload.rooms as CommRoomSummary[]);
              }
            } else if (payload.type === 'rooms:update') {
              if (Array.isArray(payload.rooms)) {
                setRooms(payload.rooms as CommRoomSummary[]);
              }
              if (Array.isArray(payload.globalParticipants)) {
                setGlobalParticipants(payload.globalParticipants as CommParticipant[]);
              }
            } else if (payload.type === 'chat:message') {
              const msg = payload.message as CommMessage;
              if (!msg || (msg.roomId && msg.roomId !== commRoomIdRef.current)) return;
              setMessages((prev) => {
                if (
                  prev.some(
                    (m) =>
                      m.id === msg.id ||
                      (msg.clientMsgId && m.clientMsgId === msg.clientMsgId)
                  )
                ) {
                  return prev;
                }
                return [...prev, msg];
              });
              setTypingPeers((prev) => {
                if (!prev[msg.senderId]) return prev;
                const next = { ...prev };
                delete next[msg.senderId];
                return next;
              });
            } else if (payload.type === 'chat:reaction') {
              const targetMsgId = String(payload.msgId || '');
              const reactions = (payload.reactions || {}) as Record<string, string[]>;
              if (!targetMsgId) return;
              setMessages((prev) =>
                prev.map((m) =>
                  m.id === targetMsgId
                    ? {
                        ...m,
                        reactions:
                          Object.keys(reactions).length > 0 ? reactions : undefined,
                      }
                    : m
                )
              );
            } else if (payload.type === 'presence:update') {
              if (Array.isArray(payload.participants)) {
                setParticipants(payload.participants as CommParticipant[]);
              }
            } else if (payload.type === 'typing:update') {
              const peerClientId = String(payload.clientId || '');
              const peerName = String(payload.userName || 'Participante');
              const isTyping = Boolean(payload.isTyping);
              if (!peerClientId || peerClientId === stableClientId) return;
              setTypingPeers((prev) => {
                const next = { ...prev };
                if (isTyping) {
                  next[peerClientId] = { userName: peerName, ts: Date.now() };
                } else {
                  delete next[peerClientId];
                }
                return next;
              });
            } else if (payload.type === 'room:activity') {
              const actRoomId = String(payload.roomId || '');
              if (!actRoomId || actRoomId === commRoomIdRef.current) return;
              setUnreadByRoom((prev) => ({
                ...prev,
                [actRoomId]: (prev[actRoomId] || 0) + 1,
              }));
              const mentions = Array.isArray(payload.mentions)
                ? (payload.mentions as string[])
                : [];
              const myName = profileRef.current.displayName.toLowerCase();
              const isMentioned = mentions.some((m) => m.toLowerCase() === myName);
              const isDirect = Boolean(payload.isDirect);
              if (isMentioned || isDirect) {
                setActivityNotice({
                  roomId: actRoomId,
                  roomTitle: String(payload.roomTitle || actRoomId),
                  senderName: String(payload.senderName || 'Participante'),
                  textSnippet: String(payload.textSnippet || ''),
                  isMentionOrDm: true,
                });
              }
            } else if (payload.type === 'webrtc:signal') {
              const fromId = String(payload.fromClientId || '');
              const fromName = String(payload.fromUserName || 'Cuadrilla');
              const sig = payload.signal as {
                kind: string;
                sdp?: RTCSessionDescriptionInit;
                candidate?: RTCIceCandidateInit;
              };
              if (!fromId || !sig) return;

              const pc = createPeerConnection(fromId, fromName, false);
              if (sig.kind === 'offer' && sig.sdp) {
                void pc
                  .setRemoteDescription(new RTCSessionDescription(sig.sdp))
                  .then(() => pc.createAnswer())
                  .then((answer) => pc.setLocalDescription(answer).then(() => answer))
                  .then((answer) => {
                    sendWsPayload({
                      type: 'webrtc:signal',
                      targetClientId: fromId,
                      signal: { kind: 'answer', sdp: answer },
                    });
                  })
                  .catch(() => {});
              } else if (sig.kind === 'answer' && sig.sdp) {
                void pc.setRemoteDescription(new RTCSessionDescription(sig.sdp)).catch(() => {});
              } else if (sig.kind === 'ice-candidate' && sig.candidate) {
                void pc.addIceCandidate(new RTCIceCandidate(sig.candidate)).catch(() => {});
              }
            }
          } catch {
            // Ignore malformed message
          }
        };

        ws.onerror = () => {
          setWsStatus('http_fallback');
        };

        ws.onclose = () => {
          wsRef.current = null;
          if (!closedByUnmount) {
            setWsStatus('http_fallback');
            reconnectTimer = window.setTimeout(connect, 3500);
          }
        };
      } catch {
        setWsStatus('http_fallback');
      }
    };

    connect();

    pollTimer = window.setInterval(() => {
      if (!wsRef.current || wsRef.current.readyState !== WebSocket.OPEN) {
        void syncRoomHttp(commRoomId, true);
      }
    }, 5000);

    return () => {
      closedByUnmount = true;
      if (reconnectTimer) window.clearTimeout(reconnectTimer);
      if (pollTimer) window.clearInterval(pollTimer);
      if (wsRef.current) {
        wsRef.current.close();
        wsRef.current = null;
      }
    };
  }, [commRoomId, stableClientId, deviceType, syncRoomHttp, createPeerConnection, sendWsPayload]);

  const stopP2pMedia = useCallback(() => {
    if (localStreamRef.current) {
      localStreamRef.current.getTracks().forEach((t) => t.stop());
      localStreamRef.current = null;
    }
    setLocalStreamState(null);
    peerConnsRef.current.forEach((pc) => pc.close());
    peerConnsRef.current.clear();
    setRemoteStreams([]);
    setMicMuted(false);
    setCamOff(false);
    setScreenSharing(false);
  }, []);

  useEffect(() => {
    return () => stopP2pMedia();
  }, [stopP2pMedia]);

  const startP2pCall = useCallback(
    async (
      modeFacing: 'user' | 'environment' = facingMode,
      audioOnly = false,
      presetOverride?: VideoQualityPreset
    ) => {
      setP2pError(null);
      if (!navigator.mediaDevices?.getUserMedia) {
        setP2pError(
          'Este navegador no permite acceso directo a cámara/micrófono. Puedes cambiar al modo Jitsi Meet arriba.'
        );
        return;
      }
      const activePreset = presetOverride ?? videoQualityPreset;
      const videoDims =
        activePreset === 'mobile_480p'
          ? { width: { ideal: 640 }, height: { ideal: 480 }, frameRate: { ideal: 24, max: 30 } }
          : { width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: 30 } };

      try {
        stopP2pMedia();
        const stream = await navigator.mediaDevices.getUserMedia({
          audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
          video: audioOnly
            ? false
            : { facingMode: { ideal: modeFacing }, ...videoDims },
        });
        if (jitsiStartAudioMuted) {
          stream.getAudioTracks().forEach((t) => {
            t.enabled = false;
          });
        }
        const effectiveCamOff = audioOnly || jitsiStartVideoMuted;
        if (effectiveCamOff) {
          stream.getVideoTracks().forEach((t) => {
            t.enabled = false;
          });
        }
        localStreamRef.current = stream;
        setLocalStreamState(stream);
        setVideoMode('webrtc_p2p');
        setVideoActive(true);
        setCamOff(effectiveCamOff);
        setMicMuted(jitsiStartAudioMuted);
        if (deviceType === 'Móvil' && mobilePane !== 'video') {
          setMobilePane('split');
        }
        sendWsPayload({
          type: 'call:status',
          inVideoCall: true,
          micMuted: jitsiStartAudioMuted,
          camOff: effectiveCamOff,
        });

        // Deterministic initiator offers (peers with smaller clientId initiate)
        participants
          .filter((p) => p.clientId !== stableClientId && p.inVideoCall)
          .forEach((peer) => {
            if (stableClientId < peer.clientId) {
              createPeerConnection(peer.clientId, peer.userName, true);
            }
          });
      } catch {
        setP2pError(
          'No se pudo acceder a cámara o micrófono. Verifica los permisos del navegador o cambia al motor Jitsi Meet en Configuración.'
        );
      }
    },
    [
      createPeerConnection,
      deviceType,
      facingMode,
      jitsiStartAudioMuted,
      jitsiStartVideoMuted,
      mobilePane,
      participants,
      sendWsPayload,
      stableClientId,
      stopP2pMedia,
      videoQualityPreset,
    ]
  );

  const handleSwitchVideoEngine = (targetMode: VideoMode) => {
    if (targetMode === videoMode) return;
    if (targetMode === 'webrtc_p2p') {
      setVideoMode('webrtc_p2p');
      if (videoActive) {
        void startP2pCall(facingMode, jitsiStartVideoMuted);
      }
    } else {
      stopP2pMedia();
      setVideoMode('jitsi');
      if (videoActive) {
        sendWsPayload({
          type: 'call:status',
          inVideoCall: true,
          micMuted: jitsiStartAudioMuted,
          camOff: jitsiStartVideoMuted,
        });
      }
    }
  };

  const handleToggleCall = (mode: VideoMode, audioOnly = false) => {
    if (videoActive && videoMode === mode) {
      stopP2pMedia();
      setVideoActive(false);
      sendWsPayload({
        type: 'call:status',
        inVideoCall: false,
        micMuted: false,
        camOff: false,
      });
      return;
    }
    setVideoMode(mode);
    if (deviceType === 'Móvil' && mobilePane !== 'video') {
      setMobilePane('split');
    }
    if (mode === 'jitsi') {
      stopP2pMedia();
      setVideoActive(true);
      sendWsPayload({
        type: 'call:status',
        inVideoCall: true,
        micMuted: jitsiStartAudioMuted,
        camOff: jitsiStartVideoMuted,
      });
    } else {
      void startP2pCall(facingMode, audioOnly);
    }
  };

  const handleToggleMic = () => {
    const next = !micMuted;
    localStreamRef.current?.getAudioTracks().forEach((t) => {
      t.enabled = !next;
    });
    setMicMuted(next);
    sendWsPayload({
      type: 'call:status',
      inVideoCall: videoActive,
      micMuted: next,
      camOff,
    });
  };

  const handleToggleCam = async () => {
    if (!localStreamRef.current) return;
    const videoTracks = localStreamRef.current.getVideoTracks();
    const videoDims =
      videoQualityPreset === 'mobile_480p'
        ? { width: { ideal: 640 }, height: { ideal: 480 }, frameRate: { ideal: 24, max: 30 } }
        : { width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: 30 } };

    if (videoTracks.length === 0 && camOff) {
      // Upgrade audio-only session to include camera track
      try {
        const camStream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: facingMode }, ...videoDims },
        });
        const newTrack = camStream.getVideoTracks()[0];
        if (newTrack) {
          localStreamRef.current.addTrack(newTrack);
          setLocalStreamState(new MediaStream(localStreamRef.current.getTracks()));
          peerConnsRef.current.forEach((pc) => {
            pc.addTrack(newTrack, localStreamRef.current!);
          });
          setCamOff(false);
          sendWsPayload({ type: 'call:status', inVideoCall: true, micMuted, camOff: false });
        }
      } catch {
        setP2pError('No se pudo activar la cámara en este dispositivo.');
      }
      return;
    }

    const next = !camOff;
    videoTracks.forEach((t) => {
      t.enabled = !next;
    });
    setCamOff(next);
    sendWsPayload({
      type: 'call:status',
      inVideoCall: videoActive,
      micMuted,
      camOff: next,
    });
  };

  const handleShareScreen = async () => {
    if (!navigator.mediaDevices || !('getDisplayMedia' in navigator.mediaDevices)) return;
    try {
      const disp = await navigator.mediaDevices.getDisplayMedia({ video: true });
      const track = disp.getVideoTracks()[0];
      if (!track) return;
      peerConnsRef.current.forEach((pc) => {
        const sender = pc.getSenders().find((s) => s.track?.kind === 'video');
        if (sender) void sender.replaceTrack(track);
      });
      if (localStreamRef.current) {
        const audioTracks = localStreamRef.current.getAudioTracks();
        const combined = new MediaStream([...audioTracks, track]);
        localStreamRef.current.getVideoTracks().forEach((t) => t.stop());
        localStreamRef.current = combined;
        setLocalStreamState(combined);
      }
      setScreenSharing(true);
      setCamOff(false);
      track.onended = () => {
        setScreenSharing(false);
        void startP2pCall(facingMode, false);
      };
    } catch {
      // Ignore cancelled screen share
    }
  };

  // Detect @mentions present in outgoing message
  const extractMentionsFromText = useCallback(
    (text: string): string[] => {
      const names = Array.from(
        new Set(
          [
            ...globalParticipants.map((p) => p.userName),
            ...participants.map((p) => p.userName),
          ].filter(Boolean)
        )
      );
      const matched: string[] = [];
      const lower = text.toLowerCase();
      names.forEach((n) => {
        if (lower.includes(`@${n.toLowerCase()}`)) {
          matched.push(n);
        }
      });
      return matched;
    },
    [globalParticipants, participants]
  );

  const handleDraftChange = (val: string) => {
    setDraftText(val);
    if (val.endsWith('@') || /\s@$/.test(val)) {
      setShowMentionPicker(true);
    }
    const now = Date.now();
    if (val.trim().length > 0 && now - typingLastSentRef.current > 2200) {
      typingLastSentRef.current = now;
      sendWsPayload({ type: 'typing:status', isTyping: true });
    }
    if (typingStopTimerRef.current) {
      window.clearTimeout(typingStopTimerRef.current);
    }
    typingStopTimerRef.current = window.setTimeout(() => {
      sendWsPayload({ type: 'typing:status', isTyping: false });
    }, 2500);
  };

  const handleInsertMention = (userName: string) => {
    setShowMentionPicker(false);
    setForumTab('forum');
    setDraftText((prev) => {
      const base = prev.endsWith('@') ? prev.slice(0, -1) : prev;
      const sep = base.length > 0 && !base.endsWith(' ') ? ' ' : '';
      return `${base}${sep}@${userName} `;
    });
    window.requestAnimationFrame(() => {
      composerInputRef.current?.focus();
    });
  };

  const handleSendMessage = async (
    e?: FormEvent,
    customKind?: 'text' | 'call_invite',
    customBody?: string
  ) => {
    e?.preventDefault();
    const text = (customBody ?? draftText).trim();
    if (!text) return;

    const clientMsgId = `cm-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    const mentions = extractMentionsFromText(text);
    const currentReply = !customBody ? replyTarget || undefined : undefined;
    const payload = {
      type: 'chat:send',
      clientMsgId,
      text,
      otRef: draftOtRef || undefined,
      tankRef: draftTankRef || undefined,
      replyTo: currentReply,
      mentions: mentions.length > 0 ? mentions : undefined,
      kind: customKind ?? 'text',
    };

    if (!customBody) {
      setDraftText('');
      setReplyTarget(null);
      setShowMentionPicker(false);
      sendWsPayload({ type: 'typing:status', isTyping: false });
    }

    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify(payload));
    } else {
      try {
        const res = await fetch(`/api/comm/rooms/${encodeURIComponent(commRoomId)}/messages`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            clientMsgId,
            senderId: stableClientId,
            senderName: displayName,
            senderRole: roleLabel,
            text,
            otRef: draftOtRef || undefined,
            tankRef: draftTankRef || undefined,
            replyTo: currentReply,
            mentions: mentions.length > 0 ? mentions : undefined,
            kind: customKind ?? 'text',
          }),
        });
        if (res.ok) {
          const json = (await res.json()) as { ok?: boolean; message?: CommMessage };
          if (json.ok && json.message) {
            setMessages((prev) =>
              prev.some((m) => m.id === json.message!.id) ? prev : [...prev, json.message!]
            );
          }
        }
      } catch {
        // Ignore network failure
      }
    }
  };

  const handleToggleReaction = async (msgId: string, emoji: string) => {
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({ type: 'chat:react', msgId, emoji }));
      return;
    }
    try {
      const res = await fetch(
        `/api/comm/rooms/${encodeURIComponent(commRoomId)}/messages/${encodeURIComponent(msgId)}/react`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ emoji, userName: displayName }),
        }
      );
      if (res.ok) {
        const json = (await res.json()) as {
          ok?: boolean;
          msgId?: string;
          reactions?: Record<string, string[]>;
        };
        if (json.ok && json.msgId) {
          setMessages((prev) =>
            prev.map((m) =>
              m.id === json.msgId
                ? {
                    ...m,
                    reactions:
                      json.reactions && Object.keys(json.reactions).length > 0
                        ? json.reactions
                        : undefined,
                  }
                : m
            )
          );
        }
      }
    } catch {
      // Ignore transient error
    }
  };

  const handleOpenDirectChat = async (peer: CommParticipant) => {
    if (peer.clientId === stableClientId) return;
    try {
      const res = await fetch('/api/comm/rooms/dm', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fromId: stableClientId,
          fromName: displayName,
          toId: peer.clientId,
          toName: peer.userName,
        }),
      });
      if (res.ok) {
        const json = (await res.json()) as {
          ok?: boolean;
          room?: { id: string };
        };
        if (json.ok && json.room?.id) {
          setCommRoomId(json.room.id);
          setForumTab('forum');
          setMobilePane('split');
        }
      }
    } catch {
      // Ignore network error
    }
  };

  const handleCreateCustomRoom = async (e: FormEvent) => {
    e.preventDefault();
    const rawTitle = newRoomTitle.trim();
    if (!rawTitle) return;
    const slug = rawTitle
      .toLowerCase()
      .replace(/[^a-z0-9-_]/g, '-')
      .replace(/-+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 48);
    if (!slug) return;

    try {
      await fetch('/api/comm/rooms', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          roomId: slug,
          title: rawTitle,
          subtitle: newRoomSubtitle.trim() || undefined,
        }),
      });
    } catch {
      // Fallback to direct WS room:join
    }

    setCommRoomId(slug);
    setNewRoomTitle('');
    setNewRoomSubtitle('');
    setShowNewRoomBox(false);
    setForumTab('forum');
    setMobilePane('split');
  };

  const handleSaveEntryProfile = (e: FormEvent) => {
    e.preventDefault();
    const cleanName = entryNameInput.trim().slice(0, 64) || 'Participante Invitado';
    const cleanRole = entryRoleInput.trim().slice(0, 48) || 'Cuadrilla';
    const cleanStatus = entryStatusInput.trim().slice(0, 40) || 'Disponible';
    setDisplayName(cleanName);
    setRoleLabel(cleanRole);
    setStatusText(cleanStatus);
    setIdentityConfirmed(true);
    persistProfile({
      userName: cleanName,
      role: cleanRole,
      statusText: cleanStatus,
      confirmed: true,
    });
    setEntryModalOpen(false);
  };

  const shareUrl = useMemo(() => {
    if (typeof window === 'undefined') return '';
    const u = new URL(window.location.href);
    u.searchParams.set('module', 'centro_comunicaciones');
    u.searchParams.set('room', commRoomId);
    return u.toString();
  }, [commRoomId]);

  const effectiveJitsiSlug = customJitsiSlug.trim() || jitsiRoomSlug;

  const jitsiEmbedUrl = useMemo(() => {
    const cleanName = encodeURIComponent(displayName || 'Cuadrilla SGM');
    const cfg = [
      `userInfo.displayName="${cleanName}"`,
      `config.startWithAudioMuted=${jitsiStartAudioMuted}`,
      `config.startWithVideoMuted=${jitsiStartVideoMuted}`,
      'config.prejoinPageEnabled=false',
      'config.disableDeepLinking=true',
      'interfaceConfig.MOBILE_APP_PROMO=false',
    ].join('&');
    return `https://meet.jit.si/${encodeURIComponent(effectiveJitsiSlug)}#${cfg}`;
  }, [displayName, effectiveJitsiSlug, jitsiStartAudioMuted, jitsiStartVideoMuted]);

  const handleOpenQrModal = async () => {
    setQrModalOpen(true);
    try {
      const url = await QRCode.toDataURL(shareUrl, { width: 260, margin: 1 });
      setQrDataUrl(url);
    } catch {
      setQrDataUrl('');
    }
  };

  const handleCopyHeaderLink = async () => {
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopiedHeaderLink(true);
      window.setTimeout(() => setCopiedHeaderLink(false), 2500);
    } catch {
      // Ignore clipboard failure
    }
  };

  const filteredPersonnelOptions = useMemo(() => {
    const q = entrySearch.trim().toLowerCase();
    if (!q) return personnelDirectory.slice(0, 12);
    return personnelDirectory
      .filter((p) => p.name.toLowerCase().includes(q) || p.role.toLowerCase().includes(q))
      .slice(0, 12);
  }, [entrySearch, personnelDirectory]);

  const otherRoomParticipants = useMemo(() => {
    const inRoomIds = new Set(participants.map((p) => p.clientId));
    return globalParticipants.filter((p) => !inRoomIds.has(p.clientId));
  }, [globalParticipants, participants]);

  const mentionCandidates = useMemo(() => {
    const map = new Map<string, CommParticipant>();
    [...participants, ...globalParticipants].forEach((p) => {
      if (p.clientId !== stableClientId && p.userName) {
        map.set(p.userName, p);
      }
    });
    return Array.from(map.values());
  }, [globalParticipants, participants, stableClientId]);

  const typingListText = useMemo(() => {
    const names = Object.values(typingPeers).map((v) => v.userName);
    if (names.length === 0) return '';
    if (names.length === 1) return `${names[0]} está escribiendo...`;
    if (names.length === 2) return `${names[0]} y ${names[1]} están escribiendo...`;
    return `${names.slice(0, 2).join(', ')} y otros están escribiendo...`;
  }, [typingPeers]);

  const totalUnreadOtherRooms = useMemo(
    () => Object.values(unreadByRoom).reduce((acc, n) => acc + n, 0),
    [unreadByRoom]
  );

  const jumpToMessage = (targetId: string) => {
    const el = document.getElementById(`comm-msg-${targetId}`);
    if (!el) return;
    el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    setHighlightedMsgId(targetId);
    window.setTimeout(() => {
      setHighlightedMsgId((cur) => (cur === targetId ? null : cur));
    }, 1800);
  };

  // Unified participant tiles for the WebRTC Conference Stage
  const stageParticipants = useMemo(() => {
    const remoteByPeer = new Map(remoteStreams.map((rs) => [rs.peerId, rs.stream]));
    const selfEntry: CommParticipant = {
      clientId: stableClientId,
      roomId: commRoomId,
      userName: displayName,
      role: roleLabel,
      statusText,
      deviceType,
      inVideoCall: videoActive,
      micMuted,
      camOff,
      joinedAtIso: new Date().toISOString(),
    };
    const peers = participants.filter((p) => p.clientId !== stableClientId);
    const all = [selfEntry, ...peers];

    return all.map((p) => {
      const isSelf = p.clientId === stableClientId;
      const stream = isSelf ? localStreamState : remoteByPeer.get(p.clientId) || null;
      return {
        participant: p,
        isSelf,
        stream,
      };
    });
  }, [
    camOff,
    commRoomId,
    deviceType,
    displayName,
    localStreamState,
    micMuted,
    participants,
    remoteStreams,
    roleLabel,
    stableClientId,
    statusText,
    videoActive,
  ]);

  const activeMediaCount = useMemo(
    () => stageParticipants.filter((sp) => sp.participant.inVideoCall || sp.stream).length,
    [stageParticipants]
  );

  const effectiveSpotlightId = useMemo(() => {
    if (stageLayout !== 'spotlight') return null;
    if (
      spotlightPeerId &&
      stageParticipants.some((sp) => sp.participant.clientId === spotlightPeerId)
    ) {
      return spotlightPeerId;
    }
    const firstRemoteWithStream = stageParticipants.find((sp) => !sp.isSelf && sp.stream);
    return (
      firstRemoteWithStream?.participant.clientId ||
      stageParticipants[0]?.participant.clientId ||
      null
    );
  }, [spotlightPeerId, stageLayout, stageParticipants]);

  const stageGridColsClass = useMemo(() => {
    const count = stageParticipants.length;
    if (count <= 1) return 'grid-cols-1';
    if (count === 2) return 'grid-cols-1 sm:grid-cols-2';
    if (count <= 4) return 'grid-cols-1 sm:grid-cols-2';
    return 'grid-cols-2 xl:grid-cols-3';
  }, [stageParticipants.length]);

  return (
    <div className="sgm-page-stack">
      {/* Top Studio Header Bar */}
      <section className="rounded-xl border border-slate-200/90 bg-gradient-to-r from-white via-white to-slate-50/90 px-4 py-3.5 shadow-xs sm:px-5 sm:py-4">
        <div className="flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2.5">
              <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-slate-900 text-sky-400">
                <Video className="h-4 w-4" />
              </span>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="truncate text-base font-bold tracking-tight text-slate-900">
                    {activeRoomTitle}
                  </h3>
                  {activeRoomIsDirect && (
                    <span className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-700">
                      <Lock className="h-3.5 w-3.5" />
                      Chat Directo
                    </span>
                  )}
                </div>
                <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500">
                  <span className="truncate">
                    {activeRoomSubtitle || 'Sala interactiva de videoconferencia y foro en vivo'}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className="font-medium text-emerald-700">
                    {wsStatus === 'connected'
                      ? 'En línea (Tiempo real)'
                      : wsStatus === 'connecting'
                        ? 'Conectando sala...'
                        : 'En línea (Sincronización HTTP)'}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono tabular-nums text-slate-700">
                    {participants.length} en sala / {globalParticipants.length} en red
                  </span>
                </div>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                setEntryNameInput(displayName);
                setEntryRoleInput(roleLabel);
                setEntryStatusInput(statusText);
                setEntryModalOpen(true);
              }}
              className="sgm-btn-secondary whitespace-nowrap shrink-0"
            >
              <UserPlus className="h-3.5 w-3.5" />
              <span>Cambiar / Ingresar Persona</span>
            </button>

            <button
              type="button"
              onClick={() => void handleCopyHeaderLink()}
              className="sgm-btn-secondary whitespace-nowrap shrink-0"
            >
              {copiedHeaderLink ? (
                <Check className="h-3.5 w-3.5 text-emerald-700" />
              ) : (
                <Copy className="h-3.5 w-3.5" />
              )}
              <span>{copiedHeaderLink ? 'Enlace Copiado' : 'Copiar Enlace'}</span>
            </button>

            <button
              type="button"
              onClick={handleOpenQrModal}
              className="sgm-btn-secondary border-emerald-300 bg-emerald-50 text-emerald-900 hover:bg-emerald-100 whitespace-nowrap shrink-0"
            >
              <QrCode className="h-3.5 w-3.5" />
              <span>Invitar QR</span>
            </button>

            <button
              type="button"
              onClick={() => setTheaterExpanded((v) => !v)}
              className="hidden lg:inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
              title="Alternar proporción entre Escenario de Video y Foro"
            >
              {theaterExpanded ? (
                <Minimize2 className="h-3.5 w-3.5" />
              ) : (
                <Maximize2 className="h-3.5 w-3.5" />
              )}
              <span>{theaterExpanded ? 'Vista Balanceada' : 'Ampliar Video'}</span>
            </button>
          </div>
        </div>

        {/* Cross-Room Mention / DM Notification */}
        {activityNotice && (
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-300 bg-amber-50 px-3.5 py-2 text-xs text-amber-950">
            <div className="min-w-0">
              <span className="font-bold">{activityNotice.senderName}</span> en{' '}
              <span className="font-semibold">{activityNotice.roomTitle}</span>: “
              {activityNotice.textSnippet}”
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => {
                  setCommRoomId(activityNotice.roomId);
                  setActivityNotice(null);
                  setForumTab('forum');
                }}
                className="rounded-md bg-amber-700 px-3 py-1 font-semibold text-white hover:bg-amber-800 whitespace-nowrap"
              >
                Abrir Sala
              </button>
              <button
                type="button"
                onClick={() => setActivityNotice(null)}
                aria-label="Descartar aviso"
                className="rounded p-1 text-amber-800 hover:bg-amber-100"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        )}

        {/* Mobile Segmented View Switcher: Video + Foro | Solo Video | Solo Foro | Salas */}
        <div className="mt-3 grid grid-cols-4 gap-1 rounded-lg bg-slate-100 p-1 lg:hidden">
          <button
            type="button"
            onClick={() => setMobilePane('split')}
            className={`inline-flex min-h-[40px] items-center justify-center gap-1 rounded-md px-1.5 py-2 text-[11px] font-semibold transition-colors whitespace-nowrap ${
              mobilePane === 'split'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <LayoutGrid className="h-3.5 w-3.5 shrink-0" />
            <span>Mixto</span>
          </button>
          <button
            type="button"
            onClick={() => setMobilePane('video')}
            className={`inline-flex min-h-[40px] items-center justify-center gap-1 rounded-md px-1.5 py-2 text-[11px] font-semibold transition-colors whitespace-nowrap ${
              mobilePane === 'video'
                ? 'bg-slate-900 text-white shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Video className="h-3.5 w-3.5 shrink-0" />
            <span>Video</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setMobilePane('forum');
              setForumTab('forum');
            }}
            className={`inline-flex min-h-[40px] items-center justify-center gap-1 rounded-md px-1.5 py-2 text-[11px] font-semibold transition-colors whitespace-nowrap ${
              mobilePane === 'forum'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <MessageSquare className="h-3.5 w-3.5 shrink-0" />
            <span>Foro ({messages.length})</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setMobilePane('directory');
              setForumTab('rooms');
            }}
            className={`inline-flex min-h-[40px] items-center justify-center gap-1 rounded-md px-1.5 py-2 text-[11px] font-semibold transition-colors whitespace-nowrap ${
              mobilePane === 'directory'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Users className="h-3.5 w-3.5 shrink-0" />
            <span>
              Salas{totalUnreadOtherRooms > 0 ? ` +${totalUnreadOtherRooms}` : ''}
            </span>
          </button>
        </div>
      </section>

      {/* Main Co-Present Workspace: Aesthetic Video Conference Studio + Complete Live Forum */}
      <div className="grid grid-cols-1 items-stretch gap-4 lg:grid-cols-12">
        {/* LEFT / PRIMARY STAGE: Video & Voice Conference Studio */}
        <section
          className={`${
            mobilePane === 'split' || mobilePane === 'video' ? 'flex' : 'hidden lg:flex'
          } flex-col overflow-hidden rounded-2xl border border-slate-800/90 bg-[#090F1D] bg-[radial-gradient(ellipse_at_top,_rgba(14,165,233,0.12),_transparent_62%)] text-slate-100 shadow-lg ${
            theaterExpanded ? 'lg:col-span-8' : 'lg:col-span-7'
          } ${
            mobilePane === 'video'
              ? 'min-h-[500px] sm:min-h-[580px] lg:h-[700px]'
              : mobilePane === 'split'
                ? 'min-h-[300px] sm:min-h-[360px] lg:h-[700px]'
                : 'lg:h-[700px]'
          }`}
        >
          {/* Studio Top Bar */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800/90 bg-slate-900/90 px-3 py-2.5 backdrop-blur-md sm:px-4 sm:py-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="flex items-center gap-2 text-xs font-semibold text-white">
                <Video className="h-4 w-4 text-sky-400 shrink-0" />
                <span className="truncate">Estudio en Vivo</span>
              </div>
              <span className="hidden sm:inline text-slate-600" aria-hidden="true">
                ·
              </span>
              <span className="font-mono text-[11px] tabular-nums text-slate-300">
                {videoActive
                  ? `En vivo · ${formatDuration(callSeconds)}`
                  : `${activeMediaCount}/${stageParticipants.length} en transmisión`}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {videoMode === 'webrtc_p2p' && (
                <div className="flex items-center gap-1 rounded-lg bg-slate-800 p-0.5">
                  <button
                    type="button"
                    onClick={() => setStageLayout('grid')}
                    title="Vista en cuadrícula"
                    className={`inline-flex min-h-[32px] items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium transition-colors whitespace-nowrap ${
                      stageLayout === 'grid'
                        ? 'bg-slate-700 text-white'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    <LayoutGrid className="h-3.5 w-3.5" />
                    <span className="hidden sm:inline">Cuadrícula</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setStageLayout('spotlight')}
                    title="Vista de enfoque principal"
                    className={`inline-flex min-h-[32px] items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium transition-colors whitespace-nowrap ${
                      stageLayout === 'spotlight'
                        ? 'bg-slate-700 text-white'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    <RectangleHorizontal className="h-3.5 w-3.5" />
                    <span className="hidden sm:inline">Enfoque</span>
                  </button>
                </div>
              )}

              {/* Quick Engine Selector */}
              <div
                className="flex items-center gap-1 rounded-lg bg-slate-800 p-0.5"
                role="group"
                aria-label="Selector rápido de motor de videollamada"
              >
                <button
                  type="button"
                  onClick={() => handleSwitchVideoEngine('webrtc_p2p')}
                  className={`min-h-[32px] rounded-md px-2.5 py-1 text-[11px] font-semibold transition-colors whitespace-nowrap ${
                    videoMode === 'webrtc_p2p'
                      ? 'bg-sky-600 text-white'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  WebRTC P2P
                </button>
                <button
                  type="button"
                  onClick={() => handleSwitchVideoEngine('jitsi')}
                  className={`min-h-[32px] rounded-md px-2.5 py-1 text-[11px] font-semibold transition-colors whitespace-nowrap ${
                    videoMode === 'jitsi'
                      ? 'bg-sky-600 text-white'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  Jitsi Iframe
                </button>
              </div>

              <button
                type="button"
                onClick={() => setVideoConfigOpen((v) => !v)}
                aria-expanded={videoConfigOpen}
                title="Configurar motor de videollamada y ajustes móviles"
                className={`inline-flex min-h-[32px] items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition-colors whitespace-nowrap ${
                  videoConfigOpen
                    ? 'border-sky-400 bg-sky-900/60 text-sky-100'
                    : 'border-slate-700 bg-slate-800 text-slate-200 hover:bg-slate-700'
                }`}
              >
                <SlidersHorizontal className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Motor / Config</span>
              </button>
            </div>
          </div>

          {/* Dynamic Video Engine Configuration Drawer */}
          {videoConfigOpen && (
            <div className="border-b border-slate-800 bg-slate-900 px-3 py-3 sm:px-4 space-y-3 text-xs">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h4 className="font-bold text-white">
                    Configuración de Motor de Videollamada
                  </h4>
                  <p className="text-[11px] text-slate-400">
                    Cambia dinámicamente entre cliente WebRTC P2P nativo o Jitsi Meet iframe y optimiza la calidad para móvil.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setVideoConfigOpen(false)}
                  aria-label="Cerrar configuración de video"
                  className="rounded-md p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              {/* Engine 2-card selector */}
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <button
                  type="button"
                  onClick={() => handleSwitchVideoEngine('webrtc_p2p')}
                  className={`flex flex-col items-start gap-1 rounded-lg border p-2.5 text-left transition-colors ${
                    videoMode === 'webrtc_p2p'
                      ? 'border-sky-500 bg-sky-950/60 text-white'
                      : 'border-slate-800 bg-slate-950/70 text-slate-300 hover:border-slate-700'
                  }`}
                >
                  <div className="flex w-full items-center justify-between">
                    <span className="font-bold text-xs">Cliente WebRTC P2P Nativo</span>
                    {videoMode === 'webrtc_p2p' && (
                      <span className="rounded bg-sky-600 px-1.5 py-0.5 text-[10px] font-bold text-white">
                        Activo
                      </span>
                    )}
                  </div>
                  <span className="text-[11px] text-slate-400">
                    Cuadrícula en vivo integrada, rotación cámara frontal/trasera y audio directo optimizado para móviles.
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => handleSwitchVideoEngine('jitsi')}
                  className={`flex flex-col items-start gap-1 rounded-lg border p-2.5 text-left transition-colors ${
                    videoMode === 'jitsi'
                      ? 'border-sky-500 bg-sky-950/60 text-white'
                      : 'border-slate-800 bg-slate-950/70 text-slate-300 hover:border-slate-700'
                  }`}
                >
                  <div className="flex w-full items-center justify-between">
                    <span className="font-bold text-xs">Motor Jitsi Meet (Iframe)</span>
                    {videoMode === 'jitsi' && (
                      <span className="rounded bg-sky-600 px-1.5 py-0.5 text-[10px] font-bold text-white">
                        Activo
                      </span>
                    )}
                  </div>
                  <span className="text-[11px] text-slate-400">
                    Sala multipunto en servidor externo Jitsi con enlace compartible sin restricciones de red NAT.
                  </span>
                </button>
              </div>

              <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                <label className="flex flex-col gap-1">
                  <span className="text-[11px] font-semibold text-slate-300">
                    Resolución / Móvil
                  </span>
                  <select
                    value={videoQualityPreset}
                    onChange={(e) => {
                      const next = e.target.value as VideoQualityPreset;
                      setVideoQualityPreset(next);
                      if (videoActive && videoMode === 'webrtc_p2p') {
                        void startP2pCall(facingMode, camOff, next);
                      }
                    }}
                    className="min-h-[38px] rounded-md border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-white"
                  >
                    <option value="mobile_480p">Móvil 480p (Fluido / Bajo consumo)</option>
                    <option value="hd_720p">HD 720p (Alta definición)</option>
                  </select>
                </label>

                <label className="flex flex-col gap-1">
                  <span className="text-[11px] font-semibold text-slate-300">
                    Cámara predeterminada
                  </span>
                  <select
                    value={facingMode}
                    onChange={(e) => {
                      const next = e.target.value as 'user' | 'environment';
                      setFacingMode(next);
                      if (videoActive && videoMode === 'webrtc_p2p') {
                        void startP2pCall(next, false);
                      }
                    }}
                    className="min-h-[38px] rounded-md border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-white"
                  >
                    <option value="user">Frontal (Selfie / Rostro)</option>
                    <option value="environment">Trasera (Inspección Campo)</option>
                  </select>
                </label>

                <label className="flex flex-col gap-1">
                  <span className="text-[11px] font-semibold text-slate-300">
                    Slug Sala Jitsi (Opcional)
                  </span>
                  <input
                    type="text"
                    value={customJitsiSlug}
                    onChange={(e) =>
                      setCustomJitsiSlug(e.target.value.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64))
                    }
                    placeholder={jitsiRoomSlug}
                    className="min-h-[38px] rounded-md border border-slate-700 bg-slate-950 px-2.5 py-1.5 font-mono text-[11px] text-white placeholder:text-slate-500"
                  />
                </label>
              </div>

              <div className="flex flex-wrap items-center gap-4 pt-1 text-[11px] text-slate-300">
                <label className="inline-flex min-h-[32px] items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={jitsiStartAudioMuted}
                    onChange={(e) => setJitsiStartAudioMuted(e.target.checked)}
                  />
                  <span>Unirse con micrófono silenciado</span>
                </label>
                <label className="inline-flex min-h-[32px] items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={jitsiStartVideoMuted}
                    onChange={(e) => setJitsiStartVideoMuted(e.target.checked)}
                  />
                  <span>Unirse con cámara apagada</span>
                </label>
              </div>
            </div>
          )}

          {/* Conference Error Banner */}
          {p2pError && videoMode === 'webrtc_p2p' && (
            <div className="flex items-center justify-between gap-2 border-b border-rose-800 bg-rose-950/90 px-4 py-2 text-xs text-rose-100">
              <span>{p2pError}</span>
              <button
                type="button"
                onClick={() => setP2pError(null)}
                className="rounded p-1 hover:bg-rose-900"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          )}

          {/* Conference Viewport */}
          {videoMode === 'jitsi' ? (
            !videoActive ? (
              <div className="flex flex-1 flex-col items-center justify-center p-5 text-center sm:p-8">
                <div className="w-full max-w-md rounded-2xl border border-slate-800/90 bg-slate-900/75 p-5 backdrop-blur-md sm:p-6">
                  <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl border border-sky-500/30 bg-sky-950/60 text-sky-400">
                    <Video className="h-6 w-6" />
                  </div>
                  <h4 className="mt-3.5 text-sm font-bold text-white sm:text-base">
                    Videoconferencia Multipunto Jitsi Meet
                  </h4>
                  <p className="mt-1.5 text-xs leading-relaxed text-slate-300">
                    Conéctate por el servidor Jitsi integrado manteniendo visible todo el foro de usuarios y chat en vivo.
                  </p>
                  <div className="mt-4 flex flex-wrap justify-center gap-4 text-xs text-slate-300">
                    <label className="inline-flex min-h-[36px] items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={jitsiStartAudioMuted}
                        onChange={(e) => setJitsiStartAudioMuted(e.target.checked)}
                      />
                      <span>Entrar silenciado</span>
                    </label>
                    <label className="inline-flex min-h-[36px] items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={jitsiStartVideoMuted}
                        onChange={(e) => setJitsiStartVideoMuted(e.target.checked)}
                      />
                      <span>Entrar sin cámara</span>
                    </label>
                  </div>
                  <div className="mt-5 flex flex-col gap-2 sm:flex-row sm:justify-center">
                    <button
                      type="button"
                      onClick={() => handleToggleCall('jitsi')}
                      className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-emerald-600 px-5 py-2.5 text-xs font-bold text-white transition-colors hover:bg-emerald-500 whitespace-nowrap"
                    >
                      <Video className="h-4 w-4" />
                      <span>Entrar con Jitsi Meet</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleToggleCall('webrtc_p2p', false)}
                      className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-slate-700 bg-slate-800/80 px-4 py-2.5 text-xs font-semibold text-slate-200 transition-colors hover:bg-slate-800 whitespace-nowrap"
                    >
                      <Radio className="h-4 w-4 text-sky-400" />
                      <span>Usar WebRTC P2P</span>
                    </button>
                  </div>
                </div>
              </div>
            ) : (
              <div
                className={`flex flex-1 flex-col ${
                  mobilePane === 'video' ? 'min-h-[480px] sm:min-h-[540px]' : 'min-h-[380px]'
                }`}
              >
                <div className="flex items-center justify-between gap-2 border-b border-slate-800 bg-slate-900 px-3 py-2 text-[11px] text-slate-300 sm:px-4">
                  <span className="truncate font-mono">Sala Jitsi: {effectiveJitsiSlug}</span>
                  <div className="flex items-center gap-2.5 shrink-0">
                    <a
                      href={`https://meet.jit.si/${encodeURIComponent(effectiveJitsiSlug)}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex min-h-[32px] items-center gap-1 font-semibold text-sky-400 hover:underline whitespace-nowrap"
                    >
                      <ExternalLink className="h-3.5 w-3.5" />
                      <span>Abrir aparte</span>
                    </a>
                    <button
                      type="button"
                      onClick={() => handleToggleCall('jitsi')}
                      className="inline-flex min-h-[34px] items-center gap-1 rounded-md bg-rose-700 px-2.5 py-1 font-bold text-white hover:bg-rose-800 whitespace-nowrap"
                    >
                      <PhoneOff className="h-3.5 w-3.5" />
                      <span>Salir</span>
                    </button>
                  </div>
                </div>
                <iframe
                  title={`Videollamada Jitsi ${activeRoomTitle}`}
                  src={jitsiEmbedUrl}
                  allow="camera; microphone; fullscreen; display-capture; autoplay"
                  className="h-full w-full flex-1 border-0 bg-slate-950"
                />
              </div>
            )
          ) : (
            /* Native WebRTC Architectural Stage (Shows everyone in room + live streams + audio speaking ring) */
            <div className="flex flex-1 flex-col overflow-hidden">
              <div className="flex-1 overflow-y-auto p-2.5 sm:p-4">
                {stageLayout === 'spotlight' && effectiveSpotlightId ? (
                  <div className="flex h-full flex-col gap-2.5 sm:gap-3">
                    {stageParticipants
                      .filter((sp) => sp.participant.clientId === effectiveSpotlightId)
                      .map((sp) => (
                        <div
                          key={sp.participant.clientId}
                          className="flex-1 min-h-[240px] sm:min-h-[290px]"
                        >
                          <ConferenceParticipantTile
                            participant={sp.participant}
                            isSelf={sp.isSelf}
                            mirrorSelf={facingMode === 'user' && !screenSharing}
                            stream={sp.stream}
                            isSpotlight
                            onToggleSpotlight={() => setStageLayout('grid')}
                            onMention={() => handleInsertMention(sp.participant.userName)}
                          />
                        </div>
                      ))}

                    {stageParticipants.length > 1 && (
                      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4">
                        {stageParticipants
                          .filter((sp) => sp.participant.clientId !== effectiveSpotlightId)
                          .map((sp) => (
                            <div key={sp.participant.clientId} className="h-28 sm:h-32">
                              <ConferenceParticipantTile
                                participant={sp.participant}
                                isSelf={sp.isSelf}
                                mirrorSelf={facingMode === 'user' && !screenSharing}
                                stream={sp.stream}
                                compact
                                onToggleSpotlight={() =>
                                  setSpotlightPeerId(sp.participant.clientId)
                                }
                                onMention={() => handleInsertMention(sp.participant.userName)}
                              />
                            </div>
                          ))}
                      </div>
                    )}
                  </div>
                ) : (
                  <div
                    className={`grid h-full auto-rows-[minmax(156px,1fr)] gap-2.5 sm:gap-3 ${stageGridColsClass}`}
                  >
                    {stageParticipants.map((sp) => (
                      <ConferenceParticipantTile
                        key={sp.participant.clientId}
                        participant={sp.participant}
                        isSelf={sp.isSelf}
                        mirrorSelf={facingMode === 'user' && !screenSharing}
                        stream={sp.stream}
                        onToggleSpotlight={() => {
                          setSpotlightPeerId(sp.participant.clientId);
                          setStageLayout('spotlight');
                        }}
                        onMention={() => handleInsertMention(sp.participant.userName)}
                      />
                    ))}
                  </div>
                )}
              </div>

              {/* Studio Media Control Dock */}
              <div className="border-t border-slate-800/90 bg-slate-950/75 px-3 py-2.5 backdrop-blur-md sm:px-4 sm:py-3">
                {!videoActive ? (
                  <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
                    <p className="text-xs text-slate-300">
                      Activa tu cámara o micrófono para que el equipo pueda verte y escucharte en vivo.
                    </p>
                    <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap sm:items-center">
                      <button
                        type="button"
                        onClick={() => handleToggleCall('webrtc_p2p', false)}
                        className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-bold text-white shadow-sm transition-colors hover:bg-emerald-500 whitespace-nowrap"
                      >
                        <Video className="h-4 w-4 shrink-0" />
                        <span>Video y Audio</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleToggleCall('webrtc_p2p', true)}
                        className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-slate-700 bg-slate-800/90 px-3.5 py-2 text-xs font-semibold text-slate-100 transition-colors hover:bg-slate-700 whitespace-nowrap"
                      >
                        <PhoneCall className="h-4 w-4 shrink-0 text-sky-400" />
                        <span>Solo Audio</span>
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="mx-auto flex w-fit max-w-full flex-wrap items-center justify-center gap-1.5 rounded-xl border border-white/10 bg-slate-900/90 p-1.5 shadow-lg sm:gap-2">
                    <button
                      type="button"
                      onClick={handleToggleMic}
                      className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
                        micMuted
                          ? 'bg-rose-600 text-white hover:bg-rose-700'
                          : 'bg-slate-800 text-slate-100 hover:bg-slate-700'
                      }`}
                    >
                      {micMuted ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4 text-emerald-400" />}
                      <span>{micMuted ? 'Activar Mic' : 'Mic'}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => void handleToggleCam()}
                      className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
                        camOff
                          ? 'bg-rose-600 text-white hover:bg-rose-700'
                          : 'bg-slate-800 text-slate-100 hover:bg-slate-700'
                      }`}
                    >
                      {camOff ? (
                        <CameraOff className="h-4 w-4" />
                      ) : (
                        <Camera className="h-4 w-4 text-sky-400" />
                      )}
                      <span>{camOff ? 'Encender' : 'Cámara'}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        const nextFacing = facingMode === 'user' ? 'environment' : 'user';
                        setFacingMode(nextFacing);
                        void startP2pCall(nextFacing, false);
                      }}
                      className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg bg-slate-800 px-3 py-2 text-xs font-semibold text-slate-100 transition-colors hover:bg-slate-700 whitespace-nowrap"
                    >
                      <RefreshCw className="h-4 w-4" />
                      <span>{facingMode === 'user' ? 'Trasera' : 'Frontal'}</span>
                    </button>

                    {typeof navigator !== 'undefined' &&
                      navigator.mediaDevices &&
                      'getDisplayMedia' in navigator.mediaDevices && (
                        <button
                          type="button"
                          onClick={() => void handleShareScreen()}
                          className={`hidden sm:inline-flex min-h-[44px] items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
                            screenSharing
                              ? 'bg-sky-600 text-white'
                              : 'bg-slate-800 text-slate-100 hover:bg-slate-700'
                          }`}
                        >
                          <MonitorUp className="h-4 w-4" />
                          <span>{screenSharing ? 'Compartiendo' : 'Pantalla'}</span>
                        </button>
                      )}

                    <button
                      type="button"
                      onClick={() => handleToggleCall('webrtc_p2p')}
                      className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg bg-rose-700 px-3.5 py-2 text-xs font-bold text-white transition-colors hover:bg-rose-800 whitespace-nowrap"
                    >
                      <PhoneOff className="h-4 w-4" />
                      <span>Salir</span>
                    </button>
                  </div>
                )}
              </div>
            </div>
          )}
        </section>

        {/* RIGHT ZONE: Complete Live Forum (Foro en Vivo | Salas | Participantes) */}
        <section
          className={`${
            mobilePane === 'video' ? 'hidden lg:flex' : 'flex'
          } flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm ${
            theaterExpanded ? 'lg:col-span-4' : 'lg:col-span-5'
          } ${mobilePane === 'split' ? 'h-[450px] lg:h-[700px]' : 'h-[600px] lg:h-[700px]'}`}
        >
          {/* Compact User Identity Header inside Forum */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50 px-4 py-2.5">
            <div className="flex min-w-0 items-center gap-2.5 text-xs">
              <span
                className={`inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-xs font-bold ${getAvatarTone(
                  displayName
                )}`}
              >
                {getInitials(displayName)}
              </span>
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 truncate font-bold text-slate-900">
                  <span className="truncate">{displayName}</span>
                  {identityConfirmed && (
                    <UserCheck className="h-3.5 w-3.5 shrink-0 text-emerald-700" />
                  )}
                </div>
                <div className="truncate text-[11px] text-slate-500">
                  {roleLabel} · {deviceType}
                </div>
              </div>
            </div>

            <select
              value={statusText}
              onChange={(e) => {
                const next = e.target.value;
                setStatusText(next);
                persistProfile({
                  userName: displayName,
                  role: roleLabel,
                  statusText: next,
                  confirmed: identityConfirmed,
                });
              }}
              aria-label="Cambiar mi estado operativo"
              className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700"
            >
              {STATUS_OPTIONS.map((opt) => (
                <option key={opt} value={opt}>
                  {opt}
                </option>
              ))}
            </select>
          </div>

          {/* Segmented Forum Navigation: Foro en Vivo | Salas | Participantes */}
          <div className="border-b border-slate-200 bg-white px-3 py-2">
            <div className="grid grid-cols-3 gap-1 rounded-lg bg-slate-100 p-1">
              <button
                type="button"
                onClick={() => {
                  setForumTab('forum');
                  if (mobilePane === 'directory') setMobilePane('forum');
                }}
                className={`inline-flex items-center justify-center gap-1.5 rounded-md py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                  forumTab === 'forum'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <MessageSquare className="h-3.5 w-3.5" />
                <span>Foro ({messages.length})</span>
              </button>
              <button
                type="button"
                onClick={() => setForumTab('rooms')}
                className={`inline-flex items-center justify-center gap-1.5 rounded-md py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                  forumTab === 'rooms'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Hash className="h-3.5 w-3.5" />
                <span>
                  Salas ({rooms.length})
                  {totalUnreadOtherRooms > 0 ? ` · +${totalUnreadOtherRooms}` : ''}
                </span>
              </button>
              <button
                type="button"
                onClick={() => setForumTab('people')}
                className={`inline-flex items-center justify-center gap-1.5 rounded-md py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                  forumTab === 'people'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Users className="h-3.5 w-3.5" />
                <span>Personas ({globalParticipants.length})</span>
              </button>
            </div>
          </div>

          {/* TAB 1: LIVE INTERACTIVE FORUM */}
          {forumTab === 'forum' && (
            <>
              {/* Quick Room Selector Bar */}
              <div className="flex items-center justify-between gap-2 border-b border-slate-100 bg-slate-50/70 px-4 py-2 text-xs">
                <div className="flex items-center gap-2 min-w-0 flex-1">
                  <span className="font-semibold text-slate-500 shrink-0">Canal:</span>
                  <select
                    value={commRoomId}
                    onChange={(e) => setCommRoomId(e.target.value)}
                    aria-label="Cambiar sala activa del foro"
                    className="min-w-0 flex-1 truncate rounded border border-slate-300 bg-white px-2 py-1 text-xs font-semibold text-slate-800"
                  >
                    {rooms.map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.title} ({r.onlineCount} en línea)
                      </option>
                    ))}
                  </select>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setForumTab('rooms');
                    setShowNewRoomBox(true);
                  }}
                  className="inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-2 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-100 whitespace-nowrap shrink-0"
                >
                  <Plus className="h-3 w-3" />
                  <span>Sala</span>
                </button>
              </div>

              {/* Visible Connected Users Strip inside Live Forum */}
              <div className="border-b border-slate-200/80 bg-slate-50/70 px-3 py-2">
                <div className="mb-1.5 flex items-center justify-between text-[11px]">
                  <span className="font-bold text-slate-700">
                    Foro en Vivo · {participants.length} conectado{participants.length === 1 ? '' : 's'}
                  </span>
                  <button
                    type="button"
                    onClick={() => setForumTab('people')}
                    className="font-semibold text-sky-700 hover:underline"
                  >
                    Ver directorio ({globalParticipants.length})
                  </button>
                </div>
                <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
                  {stageParticipants.map((sp) => {
                    const p = sp.participant;
                    return (
                      <button
                        key={p.clientId}
                        type="button"
                        onClick={() => {
                          if (!sp.isSelf) handleInsertMention(p.userName);
                        }}
                        title={
                          sp.isSelf
                            ? `${p.userName} (Tú)`
                            : `Mencionar a @${p.userName} en el foro`
                        }
                        className={`inline-flex shrink-0 items-center gap-1.5 rounded-lg border px-2 py-1 text-[11px] transition-colors ${
                          p.inVideoCall
                            ? 'border-emerald-300 bg-emerald-50/90 text-emerald-950'
                            : 'border-slate-200 bg-white text-slate-800 hover:border-sky-400'
                        }`}
                      >
                        <span
                          className={`inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[9px] font-bold ${getAvatarTone(
                            p.userName
                          )}`}
                        >
                          {getInitials(p.userName)}
                        </span>
                        <span className="max-w-[104px] truncate font-semibold">
                          {p.userName.split(' ').slice(0, 2).join(' ')}
                        </span>
                        {p.inVideoCall && !p.camOff ? (
                          <Video className="h-3 w-3 shrink-0 text-emerald-700" />
                        ) : p.inVideoCall && !p.micMuted ? (
                          <Mic className="h-3 w-3 shrink-0 text-sky-700" />
                        ) : p.micMuted ? (
                          <MicOff className="h-3 w-3 shrink-0 text-rose-500" />
                        ) : null}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Message Feed */}
              <div className="flex-1 space-y-3 overflow-y-auto bg-slate-50/40 p-3.5 sm:p-4">
                {messages.map((msg) => {
                  const isMine = msg.senderId === stableClientId;
                  const isSystem = msg.kind === 'system';
                  const linkedWo = msg.otRef
                    ? workOrders.find((w) => w.otCode === msg.otRef)
                    : undefined;
                  const mentionsMe = Boolean(
                    msg.mentions?.some(
                      (m) => m.toLowerCase() === displayName.toLowerCase()
                    )
                  );
                  const isHighlighted = highlightedMsgId === msg.id;

                  if (isSystem) {
                    return (
                      <div
                        key={msg.id}
                        id={`comm-msg-${msg.id}`}
                        className="rounded-lg border border-slate-200 bg-slate-100/80 px-3 py-2 text-center text-[11px] text-slate-600"
                      >
                        {msg.text}
                      </div>
                    );
                  }

                  const reactionEntries = msg.reactions
                    ? Object.entries(msg.reactions).filter(([, users]) => users.length > 0)
                    : [];

                  return (
                    <div
                      key={msg.id}
                      id={`comm-msg-${msg.id}`}
                      className={`flex flex-col transition-colors ${
                        isMine ? 'items-end' : 'items-start'
                      } ${isHighlighted ? 'rounded-lg ring-2 ring-amber-400 bg-amber-50/50 p-1' : ''}`}
                    >
                      <div
                        className={`max-w-[92%] rounded-xl px-3.5 py-2.5 text-xs ${
                          msg.kind === 'call_invite'
                            ? 'border border-emerald-300 bg-emerald-50 text-emerald-950'
                            : isMine
                              ? 'bg-sky-700 text-white'
                              : mentionsMe
                                ? 'border border-amber-400 bg-amber-50/80 text-slate-900'
                                : 'border border-slate-200 bg-white text-slate-900'
                        }`}
                      >
                        <div
                          className={`mb-1 flex flex-wrap items-center gap-1.5 text-[11px] ${
                            isMine && msg.kind !== 'call_invite'
                              ? 'text-sky-100'
                              : 'text-slate-500'
                          }`}
                        >
                          <span className="font-bold">{msg.senderName}</span>
                          <span aria-hidden="true">·</span>
                          <span>{msg.senderRole}</span>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono tabular-nums">
                            {new Date(msg.createdAtIso).toLocaleTimeString('es-VE', {
                              hour: '2-digit',
                              minute: '2-digit',
                            })}
                          </span>
                        </div>

                        {msg.replyTo && (
                          <button
                            type="button"
                            onClick={() => jumpToMessage(msg.replyTo!.id)}
                            className={`mb-2 block w-full rounded-lg border px-2.5 py-1.5 text-left text-[11px] ${
                              isMine && msg.kind !== 'call_invite'
                                ? 'border-sky-500/60 bg-sky-800/70 text-sky-100'
                                : 'border-slate-200 bg-slate-100 text-slate-700'
                            }`}
                          >
                            <div className="font-semibold">
                              Respuesta a {msg.replyTo.senderName}
                            </div>
                            <div className="truncate opacity-85">{msg.replyTo.textSnippet}</div>
                          </button>
                        )}

                        <p className="whitespace-pre-wrap leading-relaxed">
                          {renderMessageText(
                            msg.text,
                            msg.mentions,
                            isMine && msg.kind !== 'call_invite'
                          )}
                        </p>

                        {(msg.tankRef || msg.otRef) && (
                          <div className="mt-1.5 flex flex-wrap items-center gap-2 text-[11px] font-mono tabular-nums">
                            {msg.tankRef && <span>Tanque: {msg.tankRef}</span>}
                            {msg.otRef &&
                              (linkedWo && onSelectWorkOrder ? (
                                <button
                                  type="button"
                                  onClick={() => onSelectWorkOrder(linkedWo)}
                                  className="underline font-bold"
                                >
                                  Abrir {msg.otRef}
                                </button>
                              ) : (
                                <span>{msg.otRef}</span>
                              ))}
                          </div>
                        )}

                        {msg.kind === 'call_invite' && (
                          <button
                            type="button"
                            onClick={() => handleToggleCall('webrtc_p2p')}
                            className="mt-2 inline-flex items-center gap-1.5 rounded-md bg-emerald-700 px-3 py-1.5 text-[11px] font-bold text-white hover:bg-emerald-800 whitespace-nowrap"
                          >
                            <Video className="h-3.5 w-3.5" />
                            <span>Unirse Ahora</span>
                          </button>
                        )}

                        {reactionEntries.length > 0 && (
                          <div className="mt-2 flex flex-wrap items-center gap-1">
                            {reactionEntries.map(([emoji, users]) => {
                              const reactedByMe = users.includes(displayName);
                              return (
                                <button
                                  key={emoji}
                                  type="button"
                                  onClick={() => void handleToggleReaction(msg.id, emoji)}
                                  title={users.join(', ')}
                                  className={`inline-flex items-center gap-1 rounded border px-1.5 py-0.5 text-[11px] font-semibold tabular-nums ${
                                    reactedByMe
                                      ? 'border-amber-400 bg-amber-100 text-amber-950'
                                      : isMine && msg.kind !== 'call_invite'
                                        ? 'border-sky-500 bg-sky-800 text-white'
                                        : 'border-slate-200 bg-slate-100 text-slate-700'
                                  }`}
                                >
                                  <span>{emoji}</span>
                                  <span>{users.length}</span>
                                </button>
                              );
                            })}
                          </div>
                        )}
                      </div>

                      {/* Quick Reply & Reactions Row */}
                      <div className="mt-1 flex flex-wrap items-center gap-1 px-1 text-[11px] text-slate-500">
                        <button
                          type="button"
                          onClick={() => {
                            setReplyTarget({
                              id: msg.id,
                              senderName: msg.senderName,
                              textSnippet: msg.text.slice(0, 120),
                            });
                            composerInputRef.current?.focus();
                          }}
                          className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 font-medium text-slate-600 hover:bg-slate-200 hover:text-slate-900"
                        >
                          <CornerUpLeft className="h-3 w-3" />
                          <span>Responder</span>
                        </button>
                        <span className="text-slate-300" aria-hidden="true">
                          |
                        </span>
                        {REACTION_OPTIONS.map((emoji) => (
                          <button
                            key={emoji}
                            type="button"
                            onClick={() => void handleToggleReaction(msg.id, emoji)}
                            title={`Reaccionar ${emoji}`}
                            className="rounded px-1 py-0.5 hover:bg-slate-200"
                          >
                            {emoji}
                          </button>
                        ))}
                      </div>
                    </div>
                  );
                })}
                <div ref={messagesEndRef} />
              </div>

              {/* Live Typing Indicator */}
              {typingListText && (
                <div className="border-t border-slate-100 bg-slate-50 px-4 py-1.5 text-[11px] italic text-slate-600">
                  {typingListText}
                </div>
              )}

              {/* Forum Composer */}
              <form
                onSubmit={(e) => void handleSendMessage(e)}
                className="border-t border-slate-200 bg-white p-3"
              >
                {replyTarget && (
                  <div className="mb-2 flex items-center justify-between gap-2 rounded-lg border border-sky-200 bg-sky-50 px-3 py-1.5 text-xs">
                    <div className="min-w-0">
                      <div className="font-semibold text-sky-900">
                        Respondiendo a {replyTarget.senderName}
                      </div>
                      <div className="truncate text-[11px] text-slate-600">
                        {replyTarget.textSnippet}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setReplyTarget(null)}
                      aria-label="Cancelar respuesta"
                      className="rounded p-1 text-slate-500 hover:bg-sky-100 hover:text-slate-900"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                )}

                {showMentionPicker && mentionCandidates.length > 0 && (
                  <div className="mb-2 rounded-lg border border-slate-200 bg-slate-50 p-2">
                    <div className="mb-1 flex items-center justify-between text-[11px] font-semibold text-slate-600">
                      <span>Mencionar participante:</span>
                      <button
                        type="button"
                        onClick={() => setShowMentionPicker(false)}
                        className="text-slate-400 hover:text-slate-700"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>
                    <div className="flex flex-wrap gap-1">
                      {mentionCandidates.map((cand) => (
                        <button
                          key={cand.clientId}
                          type="button"
                          onClick={() => handleInsertMention(cand.userName)}
                          className="rounded border border-sky-200 bg-white px-2 py-0.5 text-[11px] font-semibold text-sky-900 hover:bg-sky-100"
                        >
                          @{cand.userName}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                <div className="mb-2 flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setShowMentionPicker((v) => !v)}
                    disabled={mentionCandidates.length === 0}
                    title="Mencionar a alguien conectado"
                    className="inline-flex items-center gap-1 rounded border border-slate-300 bg-slate-50 px-2 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-50 whitespace-nowrap"
                  >
                    <AtSign className="h-3 w-3" />
                    <span>Mencionar</span>
                  </button>

                  <select
                    value={draftTankRef}
                    onChange={(e) => setDraftTankRef(e.target.value as TankId | '')}
                    aria-label="Referenciar tanque"
                    className="rounded border border-slate-300 bg-slate-50 px-2 py-1 text-[11px] font-semibold text-slate-700"
                  >
                    <option value="">Tanque</option>
                    {INSTITUTIONAL_META.tanques.map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </select>

                  <select
                    value={draftOtRef}
                    onChange={(e) => setDraftOtRef(e.target.value)}
                    aria-label="Referenciar OT"
                    className="max-w-[130px] rounded border border-slate-300 bg-slate-50 px-2 py-1 font-mono text-[11px] text-slate-700"
                  >
                    <option value="">OT</option>
                    {workOrders.slice(0, 30).map((wo) => (
                      <option key={wo.otCode} value={wo.otCode}>
                        {wo.otCode} ({wo.tank})
                      </option>
                    ))}
                  </select>

                  <button
                    type="button"
                    onClick={() =>
                      void handleSendMessage(
                        undefined,
                        'call_invite',
                        `Invitación a videoconferencia en "${activeRoomTitle}". Activa tu cámara o micrófono para vernos y escucharnos en vivo.`
                      )
                    }
                    className="ml-auto inline-flex items-center gap-1 rounded border border-emerald-300 bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-emerald-900 hover:bg-emerald-100 whitespace-nowrap"
                  >
                    <Video className="h-3 w-3" />
                    <span>Convocar Video</span>
                  </button>
                </div>

                <div className="flex items-center gap-2">
                  <input
                    ref={composerInputRef}
                    type="text"
                    value={draftText}
                    onChange={(e) => handleDraftChange(e.target.value)}
                    placeholder={`Escribe al foro como ${displayName}...`}
                    className="sgm-input min-h-[42px] flex-1 py-2 text-base sm:min-h-[38px] sm:text-xs"
                  />
                  <button
                    type="submit"
                    disabled={!draftText.trim()}
                    className="sgm-btn-primary min-h-[42px] py-2 whitespace-nowrap shrink-0 sm:min-h-[38px]"
                  >
                    <Send className="h-4 w-4" />
                    <span>Enviar</span>
                  </button>
                </div>
              </form>
            </>
          )}

          {/* TAB 2: ROOMS & CUSTOM CHANNELS */}
          {forumTab === 'rooms' && (
            <div className="flex flex-1 flex-col overflow-hidden">
              <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3 text-xs">
                <span className="font-semibold text-slate-700">
                  Elige una sala o crea un canal nuevo
                </span>
                <button
                  type="button"
                  onClick={() => setShowNewRoomBox((v) => !v)}
                  className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1 font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>Nueva Sala</span>
                </button>
              </div>

              {showNewRoomBox && (
                <form
                  onSubmit={handleCreateCustomRoom}
                  className="space-y-2 border-b border-slate-200 bg-sky-50/60 p-4 text-xs"
                >
                  <input
                    type="text"
                    value={newRoomTitle}
                    onChange={(e) => setNewRoomTitle(e.target.value)}
                    placeholder="Nombre de la sala (ej. Inspección Tanque 23-03)"
                    className="sgm-input py-1.5 text-xs"
                    required
                  />
                  <input
                    type="text"
                    value={newRoomSubtitle}
                    onChange={(e) => setNewRoomSubtitle(e.target.value)}
                    placeholder="Descripción corta (opcional)"
                    className="sgm-input py-1.5 text-xs"
                  />
                  <div className="flex items-center justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setShowNewRoomBox(false)}
                      className="rounded px-2.5 py-1 font-semibold text-slate-600 hover:bg-slate-200"
                    >
                      Cancelar
                    </button>
                    <button type="submit" className="sgm-btn-primary py-1 px-3 text-xs">
                      Crear y Entrar
                    </button>
                  </div>
                </form>
              )}

              <div className="flex-1 space-y-2 overflow-y-auto p-4">
                {rooms.map((r) => {
                  const unread = unreadByRoom[r.id] || 0;
                  const isSelected = commRoomId === r.id;
                  return (
                    <button
                      key={r.id}
                      type="button"
                      onClick={() => {
                        setCommRoomId(r.id);
                        setForumTab('forum');
                        setMobilePane('split');
                      }}
                      className={`flex w-full items-start justify-between gap-3 rounded-xl border p-3 text-left text-xs transition-colors ${
                        isSelected
                          ? 'border-sky-700 bg-sky-700 text-white'
                          : 'border-slate-200 bg-white text-slate-800 hover:bg-slate-50'
                      }`}
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5 font-bold">
                          {r.isDirect ? (
                            <Lock className="h-3.5 w-3.5 shrink-0 opacity-85" />
                          ) : (
                            <Hash className="h-3.5 w-3.5 shrink-0 opacity-85" />
                          )}
                          <span className="truncate">{r.title}</span>
                        </div>
                        <p
                          className={`mt-1 truncate text-[11px] ${
                            isSelected ? 'text-sky-100' : 'text-slate-500'
                          }`}
                        >
                          {r.subtitle}
                        </p>
                      </div>
                      <div className="flex shrink-0 flex-col items-end gap-1 font-mono text-[11px] tabular-nums">
                        <span>{r.onlineCount} en línea</span>
                        {unread > 0 && (
                          <span className="rounded bg-amber-500 px-1.5 py-0.5 text-[10px] font-bold text-white">
                            +{unread} nuevos
                          </span>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* TAB 3: CONNECTED PARTICIPANTS DIRECTORY */}
          {forumTab === 'people' && (
            <div className="flex-1 space-y-4 overflow-y-auto p-4">
              <div>
                <div className="mb-2 flex items-center justify-between text-xs font-bold text-slate-800">
                  <span>En esta sala ({participants.length})</span>
                  <span className="text-[11px] font-normal text-slate-500">
                    Pueden verse, oírse y chatear
                  </span>
                </div>
                <div className="space-y-2">
                  {participants.map((p) => {
                    const isSelf = p.clientId === stableClientId;
                    return (
                      <div
                        key={p.clientId}
                        className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 text-xs"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex min-w-0 items-center gap-2.5">
                            <span
                              className={`inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-xs font-bold ${getAvatarTone(
                                p.userName
                              )}`}
                            >
                              {getInitials(p.userName)}
                            </span>
                            <div className="min-w-0">
                              <div className="truncate font-bold text-slate-900">
                                {p.userName} {isSelf ? '(Tú)' : ''}
                              </div>
                              <div className="truncate text-[11px] text-slate-600">
                                {p.role} · {p.statusText || 'Disponible'}
                              </div>
                              <div className="mt-0.5 text-[11px] text-slate-500">
                                {p.deviceType}
                                {p.inVideoCall ? ' · En videoconferencia' : ' · Solo foro'}
                                {p.inVideoCall && p.micMuted ? ' · Mic silenciado' : ''}
                              </div>
                            </div>
                          </div>
                        </div>

                        {!isSelf && (
                          <div className="mt-2.5 flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => handleInsertMention(p.userName)}
                              className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 hover:bg-slate-100 whitespace-nowrap"
                            >
                              <AtSign className="h-3.5 w-3.5" />
                              <span>Mencionar</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleOpenDirectChat(p)}
                              className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-indigo-200 bg-indigo-50 px-2.5 py-1.5 text-[11px] font-semibold text-indigo-800 hover:bg-indigo-100 whitespace-nowrap"
                            >
                              <MessageSquare className="h-3.5 w-3.5" />
                              <span>Chat Directo</span>
                            </button>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>

              {otherRoomParticipants.length > 0 && (
                <div>
                  <div className="mb-2 text-xs font-bold text-slate-700">
                    En otras salas ({otherRoomParticipants.length})
                  </div>
                  <div className="space-y-2">
                    {otherRoomParticipants.map((p) => (
                      <div
                        key={p.clientId}
                        className="rounded-xl border border-slate-200 bg-white p-3 text-xs"
                      >
                        <div className="flex items-center gap-2.5">
                          <span
                            className={`inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[11px] font-bold ${getAvatarTone(
                              p.userName
                            )}`}
                          >
                            {getInitials(p.userName)}
                          </span>
                          <div className="min-w-0 flex-1">
                            <div className="truncate font-semibold text-slate-900">{p.userName}</div>
                            <div className="truncate text-[11px] text-slate-500">
                              {p.roomTitle || p.roomId} · {p.statusText || 'Disponible'}
                            </div>
                          </div>
                        </div>
                        <div className="mt-2 flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              setCommRoomId(p.roomId);
                              setForumTab('forum');
                              setMobilePane('split');
                            }}
                            className="flex-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 hover:bg-slate-100 whitespace-nowrap"
                          >
                            Ir a su sala
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleOpenDirectChat(p)}
                            className="flex-1 rounded-lg border border-indigo-200 bg-indigo-50 px-2.5 py-1.5 text-[11px] font-semibold text-indigo-800 hover:bg-indigo-100 whitespace-nowrap"
                          >
                            Chat Directo
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {globalParticipants.length <= 1 && (
                <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 p-4 text-center text-xs text-slate-600">
                  <p className="font-semibold text-slate-800">
                    Invita a tu equipo para verse y conversar en vivo
                  </p>
                  <p className="mt-1">
                    Comparte el enlace o código QR para que ingresen desde su teléfono o PC.
                  </p>
                  <button
                    type="button"
                    onClick={handleOpenQrModal}
                    className="mt-3 inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-3.5 py-2 text-xs font-bold text-white hover:bg-emerald-800"
                  >
                    <QrCode className="h-3.5 w-3.5" />
                    <span>Mostrar QR de Acceso</span>
                  </button>
                </div>
              )}
            </div>
          )}
        </section>
      </div>

      {/* Participant Entry / Identity Modal */}
      {entryModalOpen && (
        <div className="sgm-modal-backdrop" onClick={() => setEntryModalOpen(false)}>
          <div
            className="sgm-modal-panel max-w-lg"
            onClick={(e) => e.stopPropagation()}
            role="dialog"
            aria-modal="true"
            aria-label="Identificarse en el Centro de Comunicaciones"
          >
            <div className="sgm-modal-header-light">
              <div>
                <h4 className="text-sm font-bold text-slate-900">
                  Ingresar / Identificarse en el Centro de Comunicaciones
                </h4>
                <p className="text-xs text-slate-600">
                  Elige tu nombre del equipo o regístrate para participar con video, audio y chat en vivo.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEntryModalOpen(false)}
                aria-label="Cerrar selector de participante"
                className="sgm-close-btn"
              >
                <X className="h-5 w-5 sm:h-4 sm:w-4" />
              </button>
            </div>

            <form onSubmit={handleSaveEntryProfile} className="sgm-modal-body text-xs">
              {personnelDirectory.length > 0 && (
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-slate-800">
                      Selección rápida del equipo de obra:
                    </span>
                    <input
                      type="text"
                      value={entrySearch}
                      onChange={(e) => setEntrySearch(e.target.value)}
                      placeholder="Buscar persona..."
                      className="w-44 rounded border border-slate-300 px-2 py-1 text-xs"
                    />
                  </div>
                  <div className="grid max-h-36 grid-cols-1 gap-1.5 overflow-y-auto rounded-lg border border-slate-200 bg-slate-50 p-2 sm:grid-cols-2">
                    {filteredPersonnelOptions.map((person) => (
                      <button
                        key={person.id}
                        type="button"
                        onClick={() => {
                          setEntryNameInput(person.name);
                          setEntryRoleInput(person.role);
                        }}
                        className={`flex items-center gap-2 rounded border px-2 py-1.5 text-left transition-colors ${
                          entryNameInput.trim().toLowerCase() === person.name.toLowerCase()
                            ? 'border-sky-700 bg-sky-700 text-white'
                            : 'border-slate-200 bg-white text-slate-800 hover:border-sky-400'
                        }`}
                      >
                        <span
                          className={`inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[10px] font-bold ${getAvatarTone(
                            person.name
                          )}`}
                        >
                          {getInitials(person.name)}
                        </span>
                        <div className="min-w-0">
                          <div className="truncate font-semibold">{person.name}</div>
                          <div className="truncate text-[10px] opacity-80">{person.role}</div>
                        </div>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block font-semibold text-slate-700">
                    Nombre y Apellido
                  </label>
                  <input
                    type="text"
                    value={entryNameInput}
                    onChange={(e) => setEntryNameInput(e.target.value)}
                    placeholder="Ej. Ing. María Gómez"
                    className="sgm-input"
                    required
                  />
                </div>
                <div>
                  <label className="mb-1 block font-semibold text-slate-700">
                    Cargo / Especialidad
                  </label>
                  <input
                    type="text"
                    list="comm-role-suggestions"
                    value={entryRoleInput}
                    onChange={(e) => setEntryRoleInput(e.target.value)}
                    placeholder="Ej. Inspector QA/QC"
                    className="sgm-input"
                    required
                  />
                  <datalist id="comm-role-suggestions">
                    {ROLE_QUICK_OPTIONS.map((opt) => (
                      <option key={opt} value={opt} />
                    ))}
                  </datalist>
                </div>
              </div>

              <div>
                <label className="mb-1 block font-semibold text-slate-700">
                  Estado inicial en sala
                </label>
                <select
                  value={entryStatusInput}
                  onChange={(e) => setEntryStatusInput(e.target.value)}
                  className="sgm-input"
                >
                  {STATUS_OPTIONS.map((opt) => (
                    <option key={opt} value={opt}>
                      {opt}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEntryModalOpen(false)}
                  className="sgm-btn-secondary"
                >
                  Cancelar
                </button>
                <button type="submit" className="sgm-btn-primary">
                  <UserCheck className="h-4 w-4" />
                  <span>Ingresar e Interactuar</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* QR Invite Modal */}
      {qrModalOpen && (
        <div className="sgm-modal-backdrop" onClick={() => setQrModalOpen(false)}>
          <div
            className="sgm-modal-panel max-w-md"
            onClick={(e) => e.stopPropagation()}
            role="dialog"
            aria-modal="true"
            aria-label="Invitación QR a sala de comunicaciones"
          >
            <div className="sgm-modal-header-light">
              <div>
                <h4 className="text-sm font-bold text-slate-900">
                  Invitar Personas al Foro y Videoconferencia
                </h4>
                <p className="text-xs text-slate-600">{activeRoomTitle}</p>
              </div>
              <button
                type="button"
                onClick={() => setQrModalOpen(false)}
                aria-label="Cerrar código QR de invitación"
                className="sgm-close-btn"
              >
                <X className="h-5 w-5 sm:h-4 sm:w-4" />
              </button>
            </div>
            <div className="sgm-modal-body items-center text-center text-xs">
              {qrDataUrl && (
                <img
                  src={qrDataUrl}
                  alt="Código QR sala de chat y videoconferencia"
                  className="mx-auto h-56 w-56 rounded-lg border border-slate-200 p-2"
                />
              )}
              <p className="text-slate-600">
                Cualquier persona puede escanear este QR o abrir el enlace directo desde su teléfono o PC, ingresar su nombre y verse, escucharse y escribirse en vivo.
              </p>
              <div className="flex w-full flex-col gap-2">
                <input
                  type="text"
                  readOnly
                  value={shareUrl}
                  className="sgm-input font-mono text-[11px]"
                />
                <button
                  type="button"
                  onClick={async () => {
                    try {
                      await navigator.clipboard.writeText(shareUrl);
                      setCopiedLink(true);
                      window.setTimeout(() => setCopiedLink(false), 2500);
                    } catch {
                      // Ignore clipboard errors
                    }
                  }}
                  className="sgm-btn-primary w-full"
                >
                  {copiedLink ? 'Enlace copiado al portapapeles' : 'Copiar enlace directo'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

interface ConferenceParticipantTileProps {
  participant: CommParticipant;
  isSelf: boolean;
  mirrorSelf?: boolean;
  stream: MediaStream | null;
  isSpotlight?: boolean;
  compact?: boolean;
  onToggleSpotlight: () => void;
  onMention: () => void;
}

function ConferenceParticipantTile({
  participant,
  isSelf,
  mirrorSelf = true,
  stream,
  isSpotlight = false,
  compact = false,
  onToggleSpotlight,
  onMention,
}: ConferenceParticipantTileProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [audioUnlockNeeded, setAudioUnlockNeeded] = useState(false);

  const hasLiveVideoTrack = Boolean(
    stream && stream.getVideoTracks().some((t) => t.readyState === 'live' && t.enabled)
  );
  const showVideoFeed = Boolean(stream && hasLiveVideoTrack && !participant.camOff);
  const isSpeaking = useSpeakingDetector(stream, Boolean(participant.micMuted));

  useEffect(() => {
    setAudioUnlockNeeded(false);
    const vEl = videoRef.current;
    if (vEl) {
      vEl.srcObject = stream || null;
      if (stream) {
        void vEl.play().catch(() => {});
      }
    }
    const aEl = audioRef.current;
    if (aEl && !isSelf) {
      aEl.srcObject = stream || null;
      if (stream) {
        void aEl.play().catch(() => {
          setAudioUnlockNeeded(true);
        });
      }
    }
  }, [isSelf, stream, showVideoFeed]);

  const handleUnlockMobileAudio = () => {
    const promises: Promise<void>[] = [];
    if (audioRef.current) promises.push(audioRef.current.play());
    if (videoRef.current) promises.push(videoRef.current.play());
    void Promise.allSettled(promises).then(() => {
      setAudioUnlockNeeded(false);
    });
  };

  return (
    <div
      className={`group relative flex h-full min-h-[140px] w-full flex-col items-center justify-center overflow-hidden rounded-xl border bg-gradient-to-b from-slate-800/80 to-slate-950 transition-all ${
        isSpeaking
          ? 'border-emerald-400 ring-2 ring-emerald-400/60 shadow-lg shadow-emerald-950/30'
          : 'border-slate-800/90 hover:border-slate-600'
      }`}
    >
      {/* Dedicated audio element ensures remote participants are heard clearly even on audio-only */}
      {!isSelf && stream && <audio ref={audioRef} autoPlay playsInline className="hidden" />}

      {showVideoFeed ? (
        <video
          ref={videoRef}
          autoPlay
          muted={isSelf}
          playsInline
          className={`h-full w-full object-cover ${isSelf && mirrorSelf ? '-scale-x-100' : ''}`}
        />
      ) : (
        <div className="flex flex-col items-center justify-center px-3 py-4 text-center">
          <div
            className={`flex items-center justify-center rounded-full font-bold shadow-inner transition-transform ${
              compact ? 'h-11 w-11 text-sm' : isSpotlight ? 'h-24 w-24 text-2xl' : 'h-14 w-14 text-base sm:h-16 sm:w-16 sm:text-lg'
            } ${getAvatarTone(participant.userName)} ${
              isSpeaking ? 'scale-105 ring-4 ring-emerald-400/60' : 'ring-2 ring-white/10'
            }`}
          >
            {getInitials(participant.userName)}
          </div>
          {!compact && (
            <>
              <div className="mt-2.5 text-xs font-bold text-white sm:mt-3 sm:text-sm">
                {participant.userName} {isSelf ? '(Tú)' : ''}
              </div>
              <div className="mt-0.5 text-[11px] text-slate-300/90">
                {participant.role} · {participant.statusText || 'Disponible'}
              </div>
              {participant.inVideoCall && participant.camOff && (
                <div className="mt-1.5 inline-flex items-center gap-1 text-[11px] text-sky-300">
                  <Volume2 className="h-3.5 w-3.5" />
                  <span>Conectado por voz</span>
                </div>
              )}
            </>
          )}
        </div>
      )}

      {/* Mobile Autoplay Audio Unlock Prompt */}
      {!isSelf && audioUnlockNeeded && (
        <button
          type="button"
          onClick={handleUnlockMobileAudio}
          className="absolute left-2 top-2 z-10 inline-flex min-h-[36px] items-center gap-1 rounded-lg bg-amber-500 px-2.5 py-1 text-[11px] font-bold text-slate-950 shadow-md hover:bg-amber-400"
        >
          <Volume2 className="h-3.5 w-3.5" />
          <span>Activar Audio</span>
        </button>
      )}

      {/* Contrast Scrim & Frosted Nameplate */}
      <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 via-black/30 to-transparent p-2 sm:p-2.5">
        <div className="flex items-center justify-between gap-2 rounded-lg border border-white/10 bg-slate-950/75 px-2.5 py-1 text-[11px] backdrop-blur-md">
          <div className="flex min-w-0 items-center gap-1.5 font-semibold text-white">
            {participant.micMuted ? (
              <MicOff className="h-3.5 w-3.5 shrink-0 text-rose-400" />
            ) : isSpeaking ? (
              <Volume2 className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
            ) : (
              <Mic className="h-3.5 w-3.5 shrink-0 text-slate-300" />
            )}
            <span className="truncate">
              {participant.userName} {isSelf ? '(Tú)' : ''}
            </span>
          </div>
          {!compact && (
            <span className="hidden sm:inline shrink-0 text-[10px] text-slate-300">
              {participant.deviceType}
            </span>
          )}
        </div>
      </div>

      {/* Hover / Touch Action Controls (Spotlight / Mention) */}
      <div className="absolute right-2 top-2 flex items-center gap-1 opacity-100 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity">
        {!isSelf && (
          <button
            type="button"
            onClick={onMention}
            title={`Mencionar a ${participant.userName} en el foro`}
            className="min-h-[36px] min-w-[36px] rounded-lg border border-white/10 bg-slate-950/75 px-2 py-1 text-[11px] font-semibold text-white backdrop-blur-md hover:bg-slate-900"
          >
            @
          </button>
        )}
        <button
          type="button"
          onClick={onToggleSpotlight}
          title={isSpotlight ? 'Volver a cuadrícula' : 'Fijar en vista principal'}
          className="inline-flex min-h-[36px] min-w-[36px] items-center justify-center rounded-lg border border-white/10 bg-slate-950/75 p-1.5 text-white backdrop-blur-md hover:bg-slate-900"
        >
          {isSpotlight ? <LayoutGrid className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
        </button>
      </div>
    </div>
  );
}
