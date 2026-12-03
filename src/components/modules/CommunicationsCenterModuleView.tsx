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
  Lock,
  MessageSquare,
  Mic,
  MicOff,
  MonitorUp,
  PhoneOff,
  Plus,
  QrCode,
  Radio,
  Send,
  UserCheck,
  UserPlus,
  Users,
  Video,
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

type VideoMode = 'jitsi' | 'webrtc_p2p';

interface SavedCommProfile {
  userName: string;
  role: string;
  statusText: string;
  confirmed: boolean;
}

const CLIENT_ID_STORAGE_KEY = 'sgm_comm_client_id_v1';
const PROFILE_STORAGE_KEY = 'sgm_comm_profile_v1';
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

function getAvatarTone(name: string): string {
  const palette = [
    'bg-sky-700 text-white',
    'bg-emerald-700 text-white',
    'bg-amber-600 text-white',
    'bg-indigo-700 text-white',
    'bg-teal-700 text-white',
    'bg-rose-700 text-white',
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
    const isMention = part.startsWith('@') && mentions.some((m) => part.toLowerCase() === `@${m}`.toLowerCase());
    if (!isMention) return <span key={idx}>{part}</span>;
    return (
      <span
        key={idx}
        className={`rounded px-1 py-0.5 font-bold ${
          isMineLightText
            ? 'bg-sky-900/50 text-amber-200'
            : 'bg-sky-100 text-sky-900'
        }`}
      >
        {part}
      </span>
    );
  });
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

  // Mobile/Desktop panel focus
  const [mobileView, setMobileView] = useState<'rooms_people' | 'chat' | 'video'>('chat');

  // Video call state (Jitsi iframe + Native P2P WebRTC)
  const [videoActive, setVideoActive] = useState(false);
  const [videoMode, setVideoMode] = useState<VideoMode>('jitsi');
  const [jitsiStartAudioMuted, setJitsiStartAudioMuted] = useState(false);
  const [jitsiStartVideoMuted, setJitsiStartVideoMuted] = useState(false);

  // Native P2P WebRTC refs & state
  const localVideoRef = useRef<HTMLVideoElement | null>(null);
  const localStreamRef = useRef<MediaStream | null>(null);
  const peerConnsRef = useRef<Map<string, RTCPeerConnection>>(new Map());
  const [remoteStreams, setRemoteStreams] = useState<
    Array<{ peerId: string; userName: string; stream: MediaStream }>
  >([]);
  const [micMuted, setMicMuted] = useState(false);
  const [camOff, setCamOff] = useState(false);
  const [facingMode, setFacingMode] = useState<'user' | 'environment'>('user');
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

  // Refs for stable WS lifecycle (avoids reconnecting WS on keystrokes or video toggle)
  const profileRef = useRef({
    displayName,
    roleLabel,
    statusText,
    videoActive,
  });
  profileRef.current = { displayName, roleLabel, statusText, videoActive };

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

  const persistProfile = useCallback(
    (next: SavedCommProfile) => {
      try {
        window.localStorage.setItem(PROFILE_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // Ignore storage errors
      }
    },
    []
  );

  // Helper to fetch/heartbeat room state via HTTP (initial hydration + HTTP fallback)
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
        const stream = ev.streams[0];
        if (!stream) return;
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
              // Clear typing indicator from sender immediately when message arrives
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

    // HTTP fallback poll & heartbeat when WS is unavailable or connecting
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
    peerConnsRef.current.forEach((pc) => pc.close());
    peerConnsRef.current.clear();
    setRemoteStreams([]);
    setMicMuted(false);
    setCamOff(false);
  }, []);

  useEffect(() => {
    return () => stopP2pMedia();
  }, [stopP2pMedia]);

  const startP2pCall = useCallback(
    async (modeFacing: 'user' | 'environment' = facingMode, audioOnly = false) => {
      setP2pError(null);
      if (!navigator.mediaDevices?.getUserMedia) {
        setP2pError(
          'Este navegador no expone getUserMedia en este contexto. Utilice la pestaña Jitsi Meet Iframe.'
        );
        return;
      }
      try {
        stopP2pMedia();
        const stream = await navigator.mediaDevices.getUserMedia({
          audio: true,
          video: audioOnly
            ? false
            : { facingMode: { ideal: modeFacing }, width: { ideal: 960 }, height: { ideal: 540 } },
        });
        localStreamRef.current = stream;
        if (localVideoRef.current) {
          localVideoRef.current.srcObject = stream;
        }
        setVideoMode('webrtc_p2p');
        setVideoActive(true);
        setCamOff(audioOnly);
        sendWsPayload({ type: 'call:status', inVideoCall: true });

        participants
          .filter((p) => p.clientId !== stableClientId)
          .forEach((peer) => {
            createPeerConnection(peer.clientId, peer.userName, true);
          });
      } catch {
        setP2pError(
          'No se pudo acceder a cámara/micrófono. Verifique permisos o use Jitsi Meet.'
        );
      }
    },
    [createPeerConnection, facingMode, participants, sendWsPayload, stableClientId, stopP2pMedia]
  );

  const handleToggleCall = (mode: VideoMode) => {
    if (videoActive && videoMode === mode) {
      stopP2pMedia();
      setVideoActive(false);
      sendWsPayload({ type: 'call:status', inVideoCall: false });
      return;
    }
    setVideoMode(mode);
    setMobileView('video');
    if (mode === 'jitsi') {
      stopP2pMedia();
      setVideoActive(true);
      sendWsPayload({ type: 'call:status', inVideoCall: true });
    } else {
      void startP2pCall(facingMode, false);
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
    // Show mention picker if trailing '@'
    if (val.endsWith('@') || /\s@$/.test(val)) {
      setShowMentionPicker(true);
    }
    // Emit throttled typing indicator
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
          setMobileView('chat');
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
    setMobileView('chat');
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

  const jitsiEmbedUrl = useMemo(() => {
    const cleanName = encodeURIComponent(displayName || 'Cuadrilla SGM');
    const cfg = [
      `userInfo.displayName="${cleanName}"`,
      `config.startWithAudioMuted=${jitsiStartAudioMuted}`,
      `config.startWithVideoMuted=${jitsiStartVideoMuted}`,
      'config.prejoinPageEnabled=false',
      'config.disableDeepLinking=true',
    ].join('&');
    return `https://meet.jit.si/${encodeURIComponent(jitsiRoomSlug)}#${cfg}`;
  }, [displayName, jitsiRoomSlug, jitsiStartAudioMuted, jitsiStartVideoMuted]);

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
      .filter(
        (p) =>
          p.name.toLowerCase().includes(q) || p.role.toLowerCase().includes(q)
      )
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

  return (
    <div className="sgm-page-stack">
      {/* Top Toolbar: Identity Card, Connection Indicator & Invite Actions */}
      <section className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-sm font-bold text-slate-900 sm:text-base">
                Centro de Comunicaciones — {activeRoomTitle}
              </h3>
              {activeRoomIsDirect && (
                <span className="inline-flex items-center gap-1 rounded bg-indigo-50 px-2 py-0.5 text-[11px] font-bold text-indigo-800 border border-indigo-200">
                  <Lock className="h-3 w-3" />
                  Chat Directo
                </span>
              )}
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600">
                <span
                  className={`h-2 w-2 rounded-full ${
                    wsStatus === 'connected'
                      ? 'bg-emerald-500'
                      : wsStatus === 'connecting'
                        ? 'bg-amber-500'
                        : 'bg-sky-500'
                  }`}
                />
                {wsStatus === 'connected'
                  ? 'En línea (Tiempo real)'
                  : wsStatus === 'connecting'
                    ? 'Conectando...'
                    : 'En línea (Sincronización HTTP)'}
              </span>
            </div>
            <p className="mt-0.5 text-xs text-slate-600">
              {activeRoomSubtitle ||
                'Salas grupales, chats directos entre personas, @menciones, reacciones y videollamada integrada.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setEntryNameInput(displayName);
                setEntryRoleInput(roleLabel);
                setEntryStatusInput(statusText);
                setEntryModalOpen(true);
              }}
              className="sgm-btn-secondary border-sky-300 bg-sky-50 text-sky-900 hover:bg-sky-100"
            >
              <UserPlus className="h-3.5 w-3.5" />
              <span>Cambiar / Ingresar Persona</span>
            </button>

            <button
              type="button"
              onClick={() => void handleCopyHeaderLink()}
              className="sgm-btn-secondary"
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
              className="sgm-btn-secondary border-emerald-300 bg-emerald-50 text-emerald-900 hover:bg-emerald-100"
            >
              <QrCode className="h-3.5 w-3.5" />
              <span>Invitar QR</span>
            </button>

            <button
              type="button"
              onClick={() => handleToggleCall('jitsi')}
              className={`sgm-btn-primary ${
                videoActive && videoMode === 'jitsi' ? 'bg-rose-700 hover:bg-rose-800' : ''
              }`}
            >
              <Video className="h-3.5 w-3.5" />
              <span>
                {videoActive && videoMode === 'jitsi'
                  ? 'Finalizar Video'
                  : 'Videollamada'}
              </span>
            </button>
          </div>
        </div>

        {/* Active Participant Profile Bar */}
        <div className="mt-3 flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 pt-3">
          <div className="flex flex-wrap items-center gap-2.5 text-xs">
            <span
              className={`inline-flex h-8 w-8 items-center justify-center rounded-full text-xs font-bold ${getAvatarTone(
                displayName
              )}`}
            >
              {getInitials(displayName)}
            </span>
            <div>
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="font-bold text-slate-900">{displayName}</span>
                <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[11px] font-semibold text-slate-700">
                  {roleLabel}
                </span>
                {identityConfirmed && (
                  <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700">
                    <UserCheck className="h-3 w-3" />
                    Identificado
                  </span>
                )}
              </div>
              <div className="text-[11px] text-slate-500">
                Dispositivo: {deviceType} · Estado actual:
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
              className="rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-1 text-xs font-semibold text-slate-800"
            >
              {STATUS_OPTIONS.map((opt) => (
                <option key={opt} value={opt}>
                  {opt}
                </option>
              ))}
            </select>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600">
            <span className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-50 border border-emerald-200 px-2.5 py-1 font-semibold text-emerald-900">
              <Users className="h-3.5 w-3.5 text-emerald-700" />
              <span>{globalParticipants.length} conectados en red</span>
            </span>
            <button
              type="button"
              onClick={() => handleToggleCall('webrtc_p2p')}
              className={`sgm-btn-secondary py-1 ${
                videoActive && videoMode === 'webrtc_p2p'
                  ? 'border-rose-300 bg-rose-50 text-rose-800'
                  : ''
              }`}
            >
              <Radio className="h-3.5 w-3.5" />
              <span>{videoActive && videoMode === 'webrtc_p2p' ? 'Colgar P2P' : 'WebRTC P2P'}</span>
            </button>
          </div>
        </div>

        {/* Incoming Cross-Room Mention / DM Notification */}
        {activityNotice && (
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-950">
            <div className="min-w-0">
              <span className="font-bold">{activityNotice.senderName}</span> en{' '}
              <span className="font-semibold">{activityNotice.roomTitle}</span>: “
              {activityNotice.textSnippet}”
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setCommRoomId(activityNotice.roomId);
                  setActivityNotice(null);
                  setMobileView('chat');
                }}
                className="rounded bg-amber-700 px-2.5 py-1 font-bold text-white hover:bg-amber-800"
              >
                Abrir Chat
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

        {/* Mobile View Switcher */}
        <div className="mt-3 grid grid-cols-3 gap-2 lg:hidden">
          <button
            type="button"
            onClick={() => setMobileView('rooms_people')}
            className={`inline-flex items-center justify-center gap-1.5 rounded-lg border py-2 text-xs font-bold ${
              mobileView === 'rooms_people'
                ? 'border-sky-700 bg-sky-700 text-white'
                : 'border-slate-200 bg-slate-50 text-slate-700'
            }`}
          >
            <Users className="h-3.5 w-3.5" />
            <span>
              Salas / Gente ({globalParticipants.length})
              {totalUnreadOtherRooms > 0 ? ` · +${totalUnreadOtherRooms}` : ''}
            </span>
          </button>
          <button
            type="button"
            onClick={() => setMobileView('chat')}
            className={`inline-flex items-center justify-center gap-1.5 rounded-lg border py-2 text-xs font-bold ${
              mobileView === 'chat'
                ? 'border-sky-700 bg-sky-700 text-white'
                : 'border-slate-200 bg-slate-50 text-slate-700'
            }`}
          >
            <MessageSquare className="h-3.5 w-3.5" />
            <span>Chat ({messages.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setMobileView('video')}
            className={`inline-flex items-center justify-center gap-1.5 rounded-lg border py-2 text-xs font-bold ${
              mobileView === 'video'
                ? 'border-sky-700 bg-sky-700 text-white'
                : 'border-slate-200 bg-slate-50 text-slate-700'
            }`}
          >
            <Video className="h-3.5 w-3.5" />
            <span>Video {videoActive ? '(On)' : ''}</span>
          </button>
        </div>
      </section>

      {/* Main Split Workspace: Rooms & People Directory | Interactive Chat | Video */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        {/* Left Sidebar: Salas y Personas Conectadas */}
        <aside
          className={`${
            mobileView === 'rooms_people' ? 'flex' : 'hidden lg:flex'
          } h-[580px] flex-col overflow-hidden rounded-xl border border-slate-200 bg-white lg:col-span-3`}
        >
          {/* Channels Header + New Room */}
          <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50 px-3.5 py-2.5">
            <span className="text-xs font-bold uppercase tracking-wide text-slate-700">
              Canales y Chats ({rooms.length})
            </span>
            <button
              type="button"
              onClick={() => setShowNewRoomBox((v) => !v)}
              className="inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-2 py-1 text-[11px] font-semibold text-slate-700 hover:border-sky-600 hover:text-sky-700"
            >
              <Plus className="h-3 w-3" />
              <span>Nueva Sala</span>
            </button>
          </div>

          {showNewRoomBox && (
            <form
              onSubmit={handleCreateCustomRoom}
              className="space-y-2 border-b border-slate-200 bg-sky-50/70 p-3 text-xs"
            >
              <input
                type="text"
                value={newRoomTitle}
                onChange={(e) => setNewRoomTitle(e.target.value)}
                placeholder="Nombre visible (ej. Cuadrilla Nocturna)"
                className="sgm-input py-1.5 text-xs"
                required
              />
              <input
                type="text"
                value={newRoomSubtitle}
                onChange={(e) => setNewRoomSubtitle(e.target.value)}
                placeholder="Tema o frente de trabajo (opcional)"
                className="sgm-input py-1.5 text-xs"
              />
              <div className="flex items-center justify-end gap-1.5">
                <button
                  type="button"
                  onClick={() => setShowNewRoomBox(false)}
                  className="rounded px-2 py-1 text-[11px] font-semibold text-slate-600 hover:bg-slate-200"
                >
                  Cancelar
                </button>
                <button type="submit" className="sgm-btn-primary py-1 px-2.5 text-[11px]">
                  Crear y Entrar
                </button>
              </div>
            </form>
          )}

          {/* Room List */}
          <div className="max-h-[245px] space-y-1 overflow-y-auto border-b border-slate-200 p-2">
            {rooms.map((r) => {
              const unread = unreadByRoom[r.id] || 0;
              const isSelected = commRoomId === r.id;
              return (
                <button
                  key={r.id}
                  type="button"
                  onClick={() => {
                    setCommRoomId(r.id);
                    setMobileView('chat');
                  }}
                  className={`flex w-full items-start justify-between gap-2 rounded-lg px-2.5 py-2 text-left text-xs transition-colors ${
                    isSelected
                      ? 'bg-sky-700 text-white'
                      : 'text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5 font-semibold">
                      {r.isDirect ? (
                        <Lock className="h-3 w-3 shrink-0 opacity-80" />
                      ) : (
                        <Hash className="h-3 w-3 shrink-0 opacity-80" />
                      )}
                      <span className="truncate">{r.title}</span>
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-1">
                    {unread > 0 && (
                      <span className="rounded bg-amber-500 px-1.5 py-0.5 text-[10px] font-bold text-white">
                        +{unread}
                      </span>
                    )}
                    {r.onlineCount > 0 && (
                      <span
                        className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${
                          isSelected
                            ? 'bg-sky-900/60 text-sky-100'
                            : 'bg-emerald-100 text-emerald-800'
                        }`}
                      >
                        {r.onlineCount}
                      </span>
                    )}
                  </div>
                </button>
              );
            })}
          </div>

          {/* Connected People Directory (In-room + Across All Rooms) */}
          <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50 px-3.5 py-2">
            <span className="text-xs font-bold uppercase tracking-wide text-slate-700">
              Personas Conectadas ({globalParticipants.length})
            </span>
          </div>

          <div className="flex-1 space-y-2 overflow-y-auto p-2.5">
            {participants.length > 0 && (
              <div>
                <div className="mb-1 px-1 text-[10px] font-bold uppercase tracking-wider text-emerald-700">
                  En esta sala ({participants.length})
                </div>
                <div className="space-y-1.5">
                  {participants.map((p) => {
                    const isSelf = p.clientId === stableClientId;
                    return (
                      <div
                        key={p.clientId}
                        className="rounded-lg border border-slate-200 bg-slate-50/70 p-2 text-xs"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex min-w-0 items-center gap-2">
                            <span
                              className={`relative inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[11px] font-bold ${getAvatarTone(
                                p.userName
                              )}`}
                            >
                              {getInitials(p.userName)}
                              <span className="absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full border-2 border-white bg-emerald-500" />
                            </span>
                            <div className="min-w-0">
                              <div className="truncate font-bold text-slate-900">
                                {p.userName} {isSelf ? '(Tú)' : ''}
                              </div>
                              <div className="truncate text-[10px] text-slate-600">
                                {p.role} · {p.statusText || 'Disponible'}
                              </div>
                              <div className="text-[10px] text-slate-400">
                                {p.deviceType}
                                {p.inVideoCall ? ' · En videollamada' : ''}
                              </div>
                            </div>
                          </div>
                        </div>

                        {!isSelf && (
                          <div className="mt-2 flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => {
                                handleInsertMention(p.userName);
                                setMobileView('chat');
                              }}
                              className="inline-flex flex-1 items-center justify-center gap-1 rounded border border-slate-300 bg-white px-2 py-1 text-[10px] font-semibold text-slate-700 hover:border-sky-600 hover:text-sky-800"
                            >
                              <AtSign className="h-3 w-3" />
                              <span>Mencionar</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleOpenDirectChat(p)}
                              className="inline-flex flex-1 items-center justify-center gap-1 rounded border border-indigo-200 bg-indigo-50 px-2 py-1 text-[10px] font-semibold text-indigo-800 hover:bg-indigo-100"
                            >
                              <MessageSquare className="h-3 w-3" />
                              <span>Directo</span>
                            </button>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {otherRoomParticipants.length > 0 && (
              <div className="pt-1">
                <div className="mb-1 px-1 text-[10px] font-bold uppercase tracking-wider text-slate-500">
                  En otras salas ({otherRoomParticipants.length})
                </div>
                <div className="space-y-1.5">
                  {otherRoomParticipants.map((p) => (
                    <div
                      key={p.clientId}
                      className="rounded-lg border border-slate-200 bg-white p-2 text-xs"
                    >
                      <div className="flex items-center gap-2">
                        <span
                          className={`inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[10px] font-bold ${getAvatarTone(
                            p.userName
                          )}`}
                        >
                          {getInitials(p.userName)}
                        </span>
                        <div className="min-w-0 flex-1">
                          <div className="truncate font-semibold text-slate-900">{p.userName}</div>
                          <div className="truncate text-[10px] text-slate-500">
                            {p.roomTitle || p.roomId} · {p.statusText || 'Disponible'}
                          </div>
                        </div>
                      </div>
                      <div className="mt-1.5 flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            setCommRoomId(p.roomId);
                            setMobileView('chat');
                          }}
                          className="flex-1 rounded border border-slate-200 bg-slate-50 px-2 py-1 text-[10px] font-semibold text-slate-700 hover:bg-slate-100"
                        >
                          Ir a su sala
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleOpenDirectChat(p)}
                          className="flex-1 rounded border border-indigo-200 bg-indigo-50 px-2 py-1 text-[10px] font-semibold text-indigo-800 hover:bg-indigo-100"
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
              <div className="rounded-lg border border-dashed border-slate-300 bg-slate-50 p-3 text-center text-[11px] text-slate-600">
                <p className="font-semibold text-slate-700">
                  Invita a tu equipo para conversar en tiempo real
                </p>
                <p className="mt-1">
                  Comparte el enlace directo o el código QR para que otras personas entren desde su celular o computadora.
                </p>
                <button
                  type="button"
                  onClick={handleOpenQrModal}
                  className="mt-2 inline-flex items-center gap-1 rounded bg-emerald-700 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-emerald-800"
                >
                  <QrCode className="h-3 w-3" />
                  <span>Mostrar QR de Acceso</span>
                </button>
              </div>
            )}
          </div>
        </aside>

        {/* Center Chat Column */}
        <section
          className={`${
            mobileView === 'chat' ? 'flex' : 'hidden lg:flex'
          } h-[580px] flex-col overflow-hidden rounded-xl border border-slate-200 bg-white ${
            videoActive ? 'lg:col-span-5' : 'lg:col-span-6'
          }`}
        >
          {/* Room Subheader & Quick Participants Strip */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50 px-4 py-2.5 text-xs">
            <div className="flex items-center gap-2 font-semibold text-slate-800">
              <Users className="h-4 w-4 text-sky-700" />
              <span>En esta sala: {participants.length}</span>
            </div>
            <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-slate-600">
              {participants.slice(0, 4).map((p) => (
                <button
                  key={p.clientId}
                  type="button"
                  onClick={() => {
                    if (p.clientId !== stableClientId) {
                      handleInsertMention(p.userName);
                    }
                  }}
                  title={
                    p.clientId === stableClientId
                      ? 'Tú'
                      : `Clic para mencionar a ${p.userName}`
                  }
                  className="inline-flex items-center gap-1 rounded border border-slate-200 bg-white px-1.5 py-0.5 font-medium text-slate-700 hover:border-sky-400"
                >
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                  <span>{p.userName}</span>
                </button>
              ))}
              {participants.length > 4 && (
                <span className="text-[11px] font-semibold text-slate-500">
                  +{participants.length - 4} más
                </span>
              )}
            </div>
          </div>

          {/* Message Feed */}
          <div className="flex-1 space-y-3 overflow-y-auto bg-slate-50/40 p-4">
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
                    className="rounded-lg border border-slate-200 bg-slate-100 px-3 py-2 text-center text-[11px] text-slate-600"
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
                  } ${isHighlighted ? 'rounded-lg ring-2 ring-amber-400 bg-amber-50/40 p-1' : ''}`}
                >
                  <div
                    className={`max-w-[90%] rounded-xl px-3.5 py-2.5 text-xs ${
                      msg.kind === 'call_invite'
                        ? 'border border-emerald-300 bg-emerald-50 text-emerald-950'
                        : isMine
                          ? 'bg-sky-700 text-white'
                          : mentionsMe
                            ? 'border-2 border-amber-400 bg-amber-50/70 text-slate-900'
                            : 'border border-slate-200 bg-white text-slate-900'
                    }`}
                  >
                    <div
                      className={`mb-1 flex flex-wrap items-center gap-1.5 text-[10px] font-semibold ${
                        isMine && msg.kind !== 'call_invite'
                          ? 'text-sky-100'
                          : 'text-slate-500'
                      }`}
                    >
                      <span>{msg.senderName}</span>
                      <span>·</span>
                      <span>{msg.senderRole}</span>
                      <span>·</span>
                      <span className="font-mono">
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
                        className={`mb-2 block w-full rounded border-l-2 px-2 py-1 text-left text-[11px] ${
                          isMine && msg.kind !== 'call_invite'
                            ? 'border-sky-200 bg-sky-800/60 text-sky-100'
                            : 'border-sky-600 bg-slate-100 text-slate-700'
                        }`}
                      >
                        <div className="font-bold">Respondiendo a {msg.replyTo.senderName}</div>
                        <div className="truncate opacity-90">{msg.replyTo.textSnippet}</div>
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
                      <div className="mt-1.5 flex flex-wrap items-center gap-2 text-[11px] font-mono">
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
                        onClick={() => handleToggleCall('jitsi')}
                        className="mt-2 inline-flex items-center gap-1.5 rounded-md bg-emerald-700 px-3 py-1 text-[11px] font-bold text-white hover:bg-emerald-800"
                      >
                        <Video className="h-3 w-3" />
                        <span>Unirse a Videollamada</span>
                      </button>
                    )}

                    {/* Active Reactions Bar */}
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
                              className={`inline-flex items-center gap-1 rounded border px-1.5 py-0.5 text-[10px] font-bold ${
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
                  <div className="mt-1 flex flex-wrap items-center gap-1 px-1 text-[10px] text-slate-500">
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
                      className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 font-semibold text-slate-600 hover:bg-slate-200 hover:text-slate-900"
                    >
                      <CornerUpLeft className="h-3 w-3" />
                      <span>Responder</span>
                    </button>
                    <span className="text-slate-300">|</span>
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
            <div className="border-t border-slate-100 bg-slate-50 px-4 py-1 text-[11px] italic text-slate-600">
              {typingListText}
            </div>
          )}

          {/* Message Composer */}
          <form
            onSubmit={(e) => void handleSendMessage(e)}
            className="border-t border-slate-200 bg-white p-3"
          >
            {replyTarget && (
              <div className="mb-2 flex items-center justify-between gap-2 rounded-lg border-l-2 border-sky-700 bg-sky-50 px-3 py-1.5 text-xs">
                <div className="min-w-0">
                  <div className="font-bold text-sky-900">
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
                <div className="mb-1 flex items-center justify-between text-[10px] font-bold uppercase text-slate-600">
                  <span>Mencionar participante conectado:</span>
                  <button
                    type="button"
                    onClick={() => setShowMentionPicker(false)}
                    className="text-slate-400 hover:text-slate-700"
                  >
                    <X className="h-3 w-3" />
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
                className="inline-flex items-center gap-1 rounded border border-slate-300 bg-slate-50 px-2 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-50"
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
                <option value="">Tanque (opc.)</option>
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
                className="max-w-[165px] rounded border border-slate-300 bg-slate-50 px-2 py-1 font-mono text-[11px] text-slate-700"
              >
                <option value="">OT (opc.)</option>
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
                    `Invitación a videollamada en sala "${activeRoomTitle}". Conéctese desde su móvil o PC.`
                  )
                }
                className="ml-auto inline-flex items-center gap-1 rounded border border-emerald-300 bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-emerald-900 hover:bg-emerald-100"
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
                placeholder={`Escribe como ${displayName}... (usa @ para mencionar)`}
                className="sgm-input flex-1 py-2"
              />
              <button
                type="submit"
                disabled={!draftText.trim()}
                className="sgm-btn-primary py-2"
              >
                <Send className="h-4 w-4" />
                <span className="hidden sm:inline">Enviar</span>
              </button>
            </div>
          </form>
        </section>

        {/* Video Call Panel (Jitsi Meet Iframe + Native WebRTC P2P) */}
        <section
          className={`${
            mobileView === 'video' ? 'flex' : 'hidden lg:flex'
          } h-[580px] flex-col overflow-hidden rounded-xl border border-slate-200 bg-slate-900 text-white ${
            videoActive ? 'lg:col-span-4' : 'lg:col-span-3'
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 px-3.5 py-2.5">
            <div className="flex items-center gap-2 text-xs font-bold">
              <Video className="h-4 w-4 text-sky-400" />
              <span>{videoMode === 'jitsi' ? 'Video Grupal Jitsi' : 'WebRTC P2P'}</span>
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  stopP2pMedia();
                  setVideoMode('jitsi');
                }}
                className={`rounded px-2 py-1 text-[11px] font-semibold ${
                  videoMode === 'jitsi'
                    ? 'bg-sky-600 text-white'
                    : 'bg-slate-800 text-slate-300 hover:text-white'
                }`}
              >
                Jitsi
              </button>
              <button
                type="button"
                onClick={() => {
                  setVideoMode('webrtc_p2p');
                  if (videoActive) void startP2pCall(facingMode, false);
                }}
                className={`rounded px-2 py-1 text-[11px] font-semibold ${
                  videoMode === 'webrtc_p2p'
                    ? 'bg-sky-600 text-white'
                    : 'bg-slate-800 text-slate-300 hover:text-white'
                }`}
              >
                WebRTC
              </button>
            </div>
          </div>

          {!videoActive ? (
            <div className="flex flex-1 flex-col items-center justify-center p-5 text-center">
              <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-800 text-sky-400">
                <Video className="h-6 w-6" />
              </div>
              <h4 className="mt-3 text-xs font-bold text-white sm:text-sm">
                Videollamada ({activeRoomTitle})
              </h4>
              <p className="mt-1.5 text-xs leading-relaxed text-slate-300">
                Conversa por audio/video en vivo con los participantes conectados en esta sala desde celular o PC.
              </p>

              <div className="mt-4 flex flex-wrap justify-center gap-3 text-[11px] text-slate-300">
                <label className="inline-flex items-center gap-1.5">
                  <input
                    type="checkbox"
                    checked={jitsiStartAudioMuted}
                    onChange={(e) => setJitsiStartAudioMuted(e.target.checked)}
                  />
                  Silenciado
                </label>
                <label className="inline-flex items-center gap-1.5">
                  <input
                    type="checkbox"
                    checked={jitsiStartVideoMuted}
                    onChange={(e) => setJitsiStartVideoMuted(e.target.checked)}
                  />
                  Sin cámara
                </label>
              </div>

              <div className="mt-5 flex w-full flex-col gap-2">
                <button
                  type="button"
                  onClick={() => handleToggleCall('jitsi')}
                  className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-2.5 text-xs font-bold text-white hover:bg-emerald-500"
                >
                  <Video className="h-4 w-4" />
                  <span>Iniciar Jitsi Meet</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleToggleCall('webrtc_p2p')}
                  className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800 px-3 py-2 text-xs font-bold text-white hover:bg-slate-700"
                >
                  <Radio className="h-4 w-4 text-sky-400" />
                  <span>Iniciar WebRTC P2P</span>
                </button>
              </div>
            </div>
          ) : videoMode === 'jitsi' ? (
            <div className="flex flex-1 flex-col">
              <div className="flex items-center justify-between gap-2 bg-slate-950 px-3 py-1.5 text-[11px] text-slate-300">
                <span className="truncate font-mono">{jitsiRoomSlug}</span>
                <div className="flex items-center gap-2">
                  <a
                    href={`https://meet.jit.si/${encodeURIComponent(jitsiRoomSlug)}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-sky-400 hover:underline"
                  >
                    <ExternalLink className="h-3 w-3" />
                    <span>App móvil</span>
                  </a>
                  <button
                    type="button"
                    onClick={() => handleToggleCall('jitsi')}
                    className="inline-flex items-center gap-1 rounded bg-rose-700 px-2 py-0.5 font-bold text-white hover:bg-rose-800"
                  >
                    <PhoneOff className="h-3 w-3" />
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
          ) : (
            <div className="flex flex-1 flex-col">
              {p2pError && (
                <div className="bg-rose-900/80 px-4 py-2 text-xs text-rose-100">
                  {p2pError}
                </div>
              )}

              <div className="grid flex-1 grid-cols-1 gap-2 overflow-y-auto p-3">
                <div className="relative flex min-h-[160px] items-center justify-center overflow-hidden rounded-lg border border-slate-700 bg-slate-950">
                  <video
                    ref={localVideoRef}
                    autoPlay
                    muted
                    playsInline
                    className="h-full w-full object-cover"
                  />
                  <span className="absolute bottom-2 left-2 rounded bg-black/70 px-2 py-0.5 text-[11px] font-semibold">
                    Tú ({displayName})
                  </span>
                </div>

                {remoteStreams.map((rs) => (
                  <RemoteVideoTile
                    key={rs.peerId}
                    userName={rs.userName}
                    stream={rs.stream}
                  />
                ))}

                {remoteStreams.length === 0 && (
                  <div className="flex min-h-[140px] items-center justify-center rounded-lg border border-dashed border-slate-700 p-4 text-center text-xs text-slate-400">
                    Esperando a otros participantes en WebRTC P2P. Comparte el enlace o QR para conectar otro equipo.
                  </div>
                )}
              </div>

              <div className="flex flex-wrap items-center justify-center gap-1.5 border-t border-slate-800 bg-slate-950 p-2.5">
                <button
                  type="button"
                  onClick={() => {
                    const next = !micMuted;
                    localStreamRef.current?.getAudioTracks().forEach((t) => {
                      t.enabled = !next;
                    });
                    setMicMuted(next);
                  }}
                  className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-semibold ${
                    micMuted ? 'bg-rose-700 text-white' : 'bg-slate-800 text-slate-100'
                  }`}
                >
                  {micMuted ? <MicOff className="h-3.5 w-3.5" /> : <Mic className="h-3.5 w-3.5" />}
                  <span>{micMuted ? 'Activar Mic' : 'Silenciar'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    const next = !camOff;
                    localStreamRef.current?.getVideoTracks().forEach((t) => {
                      t.enabled = !next;
                    });
                    setCamOff(next);
                  }}
                  className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-semibold ${
                    camOff ? 'bg-rose-700 text-white' : 'bg-slate-800 text-slate-100'
                  }`}
                >
                  {camOff ? <CameraOff className="h-3.5 w-3.5" /> : <Camera className="h-3.5 w-3.5" />}
                  <span>{camOff ? 'Cámara' : 'Apagar Cám'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    const nextFacing = facingMode === 'user' ? 'environment' : 'user';
                    setFacingMode(nextFacing);
                    void startP2pCall(nextFacing, false);
                  }}
                  className="inline-flex items-center gap-1 rounded-lg bg-slate-800 px-2.5 py-1.5 text-xs font-semibold text-slate-100"
                >
                  <Camera className="h-3.5 w-3.5" />
                  <span>Rotar</span>
                </button>

                {typeof navigator !== 'undefined' &&
                  navigator.mediaDevices &&
                  'getDisplayMedia' in navigator.mediaDevices && (
                    <button
                      type="button"
                      onClick={async () => {
                        try {
                          const disp = await navigator.mediaDevices.getDisplayMedia({
                            video: true,
                          });
                          const track = disp.getVideoTracks()[0];
                          if (!track) return;
                          peerConnsRef.current.forEach((pc) => {
                            const sender = pc
                              .getSenders()
                              .find((s) => s.track?.kind === 'video');
                            if (sender) void sender.replaceTrack(track);
                          });
                          if (localVideoRef.current) {
                            localVideoRef.current.srcObject = disp;
                          }
                        } catch {
                          // Ignore cancelled screen share
                        }
                      }}
                      className="inline-flex items-center gap-1 rounded-lg bg-slate-800 px-2.5 py-1.5 text-xs font-semibold text-slate-100"
                    >
                      <MonitorUp className="h-3.5 w-3.5" />
                      <span>Pantalla</span>
                    </button>
                  )}

                <button
                  type="button"
                  onClick={() => handleToggleCall('webrtc_p2p')}
                  className="inline-flex items-center gap-1 rounded-lg bg-rose-700 px-2.5 py-1.5 text-xs font-bold text-white"
                >
                  <PhoneOff className="h-3.5 w-3.5" />
                  <span>Colgar</span>
                </button>
              </div>
            </div>
          )}
        </section>
      </div>

      {/* Participant Entry / Identity Modal */}
      {entryModalOpen && (
        <div
          className="sgm-modal-backdrop"
          onClick={() => setEntryModalOpen(false)}
        >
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
                  Elige tu nombre del personal o regístrate como participante para interactuar con todos en tiempo real.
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
                  Invitar Personas al Chat y Video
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
                  alt="Código QR sala de chat y videollamada"
                  className="mx-auto h-56 w-56 rounded-lg border border-slate-200 p-2"
                />
              )}
              <p className="text-slate-600">
                Cualquier integrante puede escanear este QR o abrir el enlace directo desde su teléfono o PC, ingresar su nombre y chatear en tiempo real.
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

function RemoteVideoTile({ userName, stream }: { userName: string; stream: MediaStream }) {
  const ref = useRef<HTMLVideoElement | null>(null);
  useEffect(() => {
    if (ref.current) {
      ref.current.srcObject = stream;
    }
  }, [stream]);

  return (
    <div className="relative flex min-h-[160px] items-center justify-center overflow-hidden rounded-lg border border-slate-700 bg-slate-950">
      <video ref={ref} autoPlay playsInline className="h-full w-full object-cover" />
      <span className="absolute bottom-2 left-2 rounded bg-black/70 px-2 py-0.5 text-[11px] font-semibold text-white">
        {userName}
      </span>
    </div>
  );
}
