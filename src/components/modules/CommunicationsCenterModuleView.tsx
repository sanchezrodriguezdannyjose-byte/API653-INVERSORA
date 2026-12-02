import { FormEvent, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import QRCode from 'qrcode';
import {
  Camera,
  CameraOff,
  ExternalLink,
  Hash,
  MessageSquare,
  Mic,
  MicOff,
  MonitorUp,
  PhoneOff,
  Plus,
  QrCode,
  Radio,
  Send,
  Smartphone,
  Users,
  Video,
  X,
} from 'lucide-react';
import { INSTITUTIONAL_META, TankId, WorkOrder, WORK_ORDERS } from '../../data/activitiesData';
import { useSgmWorkspace } from '../../context/SgmWorkspaceContext';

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
  kind: 'text' | 'system' | 'call_invite';
  createdAtIso: string;
}

interface CommParticipant {
  clientId: string;
  userName: string;
  role: string;
  deviceType: 'Móvil' | 'Escritorio';
  inVideoCall: boolean;
  joinedAtIso: string;
}

interface CommRoomSummary {
  id: string;
  title: string;
  subtitle: string;
  jitsiRoomName: string;
  onlineCount: number;
  messageCount: number;
}

interface CommunicationsCenterModuleViewProps {
  activeUserName: string;
  activeUserRole: string;
  workOrders?: WorkOrder[];
  onSelectWorkOrder?: (wo: WorkOrder) => void;
}

type VideoMode = 'jitsi' | 'webrtc_p2p';

const CLIENT_ID_STORAGE_KEY = 'sgm_comm_client_id_v1';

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

export function CommunicationsCenterModuleView({
  activeUserName,
  activeUserRole,
  workOrders = WORK_ORDERS,
  onSelectWorkOrder,
}: CommunicationsCenterModuleViewProps) {
  const { commRoomId, setCommRoomId } = useSgmWorkspace();
  const stableClientId = useMemo(getOrCreateStableClientId, []);
  const deviceType = useMemo(detectDeviceType, []);

  const [displayName, setDisplayName] = useState<string>(
    activeUserName || 'Técnico de Campo'
  );
  const [roleLabel, setRoleLabel] = useState<string>(activeUserRole || 'Cuadrilla');

  useEffect(() => {
    if (activeUserName) setDisplayName(activeUserName);
  }, [activeUserName]);

  useEffect(() => {
    if (activeUserRole) setRoleLabel(activeUserRole);
  }, [activeUserRole]);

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
  const [jitsiRoomSlug, setJitsiRoomSlug] = useState('SGMAPI653Inversorageneralcampana');
  const [messages, setMessages] = useState<CommMessage[]>([]);
  const [participants, setParticipants] = useState<CommParticipant[]>([]);
  const [wsStatus, setWsStatus] = useState<'connecting' | 'connected' | 'http_fallback'>(
    'connecting'
  );

  // Composer state
  const [draftText, setDraftText] = useState('');
  const [draftOtRef, setDraftOtRef] = useState('');
  const [draftTankRef, setDraftTankRef] = useState<TankId | ''>('');
  const [newRoomInput, setNewRoomInput] = useState('');
  const [showNewRoomBox, setShowNewRoomBox] = useState(false);

  // Mobile/Desktop panel focus
  const [mobileView, setMobileView] = useState<'chat' | 'video'>('chat');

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

  const wsRef = useRef<WebSocket | null>(null);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);

  const scrollToBottom = useCallback(() => {
    window.requestAnimationFrame(() => {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    });
  }, []);

  useEffect(() => {
    scrollToBottom();
  }, [messages.length, scrollToBottom]);

  // Helper to fetch room state via HTTP (initial/fallback)
  const fetchRoomHttp = useCallback(async (roomId: string) => {
    try {
      const [roomsRes, detailRes] = await Promise.all([
        fetch('/api/comm/rooms'),
        fetch(`/api/comm/rooms/${encodeURIComponent(roomId)}`),
      ]);
      if (roomsRes.ok) {
        const rJson = (await roomsRes.json()) as { ok?: boolean; rooms?: CommRoomSummary[] };
        if (rJson.ok && Array.isArray(rJson.rooms)) {
          setRooms(rJson.rooms);
        }
      }
      if (detailRes.ok) {
        const dJson = (await detailRes.json()) as {
          ok?: boolean;
          room?: {
            id: string;
            title: string;
            jitsiRoomName: string;
            messages: CommMessage[];
          };
          participants?: CommParticipant[];
        };
        if (dJson.ok && dJson.room) {
          setActiveRoomTitle(dJson.room.title);
          setJitsiRoomSlug(dJson.room.jitsiRoomName);
          setMessages(dJson.room.messages);
          if (Array.isArray(dJson.participants)) {
            setParticipants(dJson.participants);
          }
        }
      }
    } catch {
      // Ignore transient network errors
    }
  }, []);

  // Native WebRTC peer connection builder
  const sendWsPayload = useCallback((payload: unknown) => {
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify(payload));
    }
  }, []);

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

  // Connect WebSocket with auto-reconnect
  useEffect(() => {
    let closedByUnmount = false;
    let reconnectTimer: number | null = null;
    let pollTimer: number | null = null;

    void fetchRoomHttp(commRoomId);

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
          ws.send(
            JSON.stringify({
              type: 'room:join',
              roomId: commRoomId,
              clientId: stableClientId,
              userName: displayName,
              role: roleLabel,
              deviceType,
              inVideoCall: videoActive,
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
                jitsiRoomName: string;
                messages: CommMessage[];
              };
              if (room) {
                setActiveRoomTitle(room.title);
                setJitsiRoomSlug(room.jitsiRoomName);
                setMessages(room.messages ?? []);
              }
              if (Array.isArray(payload.participants)) {
                setParticipants(payload.participants as CommParticipant[]);
              }
              if (Array.isArray(payload.rooms)) {
                setRooms(payload.rooms as CommRoomSummary[]);
              }
            } else if (payload.type === 'chat:message') {
              const msg = payload.message as CommMessage;
              if (!msg) return;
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
            } else if (payload.type === 'presence:update') {
              if (Array.isArray(payload.participants)) {
                setParticipants(payload.participants as CommParticipant[]);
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

    // HTTP fallback poll if WebSocket is unavailable
    pollTimer = window.setInterval(() => {
      if (!wsRef.current || wsRef.current.readyState !== WebSocket.OPEN) {
        void fetchRoomHttp(commRoomId);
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
  }, [
    commRoomId,
    stableClientId,
    displayName,
    roleLabel,
    deviceType,
    fetchRoomHttp,
    createPeerConnection,
    sendWsPayload,
    videoActive,
  ]);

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

        // Initiate WebRTC offers to peers already in room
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

  const handleSendMessage = async (e?: FormEvent, customKind?: 'text' | 'call_invite', customBody?: string) => {
    e?.preventDefault();
    const text = (customBody ?? draftText).trim();
    if (!text) return;

    const clientMsgId = `cm-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    const payload = {
      type: 'chat:send',
      clientMsgId,
      text,
      otRef: draftOtRef || undefined,
      tankRef: draftTankRef || undefined,
      kind: customKind ?? 'text',
    };

    if (!customBody) {
      setDraftText('');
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

  const handleCreateCustomRoom = (e: FormEvent) => {
    e.preventDefault();
    const slug = newRoomInput
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9-_]/g, '-')
      .replace(/-+/g, '-');
    if (!slug) return;
    setCommRoomId(slug);
    setNewRoomInput('');
    setShowNewRoomBox(false);
  };

  return (
    <div className="sgm-page-stack">
      {/* Top Toolbar: Identity, Live WS Telemetry & Mobile QR Invite */}
      <section className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-sm font-bold text-slate-900 sm:text-base">
                Centro de Comunicaciones de Cuadrillas — {activeRoomTitle}
              </h3>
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
                  ? 'En línea (WebSocket en tiempo real)'
                  : wsStatus === 'connecting'
                    ? 'Conectando...'
                    : 'Sincronización HTTP activa'}
              </span>
            </div>
            <p className="mt-0.5 text-xs text-slate-600">
              Chat escrito grupal multi-dispositivo y videollamada gratuita por Jitsi Meet o WebRTC P2P directo sin costo de licencia.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleOpenQrModal}
              className="sgm-btn-secondary border-emerald-300 bg-emerald-50 text-emerald-900 hover:bg-emerald-100"
            >
              <QrCode className="h-3.5 w-3.5" />
              <span>Invitar Móvil (QR)</span>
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
                  ? 'Finalizar Videollamada'
                  : 'Videollamada Jitsi'}
              </span>
            </button>

            <button
              type="button"
              onClick={() => handleToggleCall('webrtc_p2p')}
              className={`sgm-btn-secondary ${
                videoActive && videoMode === 'webrtc_p2p'
                  ? 'border-rose-300 bg-rose-50 text-rose-800'
                  : ''
              }`}
            >
              <Radio className="h-3.5 w-3.5" />
              <span>
                {videoActive && videoMode === 'webrtc_p2p' ? 'Colgar WebRTC' : 'WebRTC P2P'}
              </span>
            </button>
          </div>
        </div>

        {/* User Name & Channel Strip */}
        <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-slate-200 pt-3">
          <div className="flex items-center gap-1.5 text-xs">
            <Smartphone className="h-3.5 w-3.5 text-slate-500" />
            <span className="font-semibold text-slate-700">Tu Nombre:</span>
            <input
              type="text"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              className="w-40 rounded border border-slate-300 bg-white px-2 py-1 text-xs font-semibold text-slate-900"
            />
          </div>

          <div className="flex flex-1 flex-wrap items-center gap-1.5">
            {rooms.map((r) => (
              <button
                key={r.id}
                type="button"
                onClick={() => setCommRoomId(r.id)}
                className={`inline-flex items-center gap-1 rounded-md border px-2.5 py-1.5 text-xs font-semibold transition-colors ${
                  commRoomId === r.id
                    ? 'border-sky-700 bg-sky-700 text-white'
                    : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                }`}
              >
                <Hash className="h-3 w-3" />
                <span>{r.title}</span>
              </button>
            ))}

            {!showNewRoomBox ? (
              <button
                type="button"
                onClick={() => setShowNewRoomBox(true)}
                className="inline-flex items-center gap-1 rounded-md border border-dashed border-slate-300 px-2.5 py-1.5 text-xs font-semibold text-slate-600 hover:border-sky-600 hover:text-sky-700"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Nueva Sala</span>
              </button>
            ) : (
              <form onSubmit={handleCreateCustomRoom} className="inline-flex items-center gap-1">
                <input
                  type="text"
                  value={newRoomInput}
                  onChange={(e) => setNewRoomInput(e.target.value)}
                  placeholder="ej. cuadrilla-nocturna"
                  className="w-36 rounded border border-slate-300 px-2 py-1 text-xs"
                />
                <button type="submit" className="sgm-btn-primary py-1 px-2.5">
                  Crear
                </button>
                <button
                  type="button"
                  onClick={() => setShowNewRoomBox(false)}
                  className="rounded p-1 text-slate-500 hover:text-slate-800"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </form>
            )}
          </div>
        </div>

        {/* Mobile Chat / Video Toggle */}
        <div className="mt-3 grid grid-cols-2 gap-2 lg:hidden">
          <button
            type="button"
            onClick={() => setMobileView('chat')}
            className={`inline-flex items-center justify-center gap-1.5 rounded-lg border py-2 text-xs font-bold ${
              mobileView === 'chat'
                ? 'border-sky-700 bg-sky-700 text-white'
                : 'border-slate-200 bg-slate-50 text-slate-700'
            }`}
          >
            <MessageSquare className="h-4 w-4" />
            <span>Chat Escrito ({messages.length})</span>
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
            <Video className="h-4 w-4" />
            <span>Videollamada {videoActive ? '(Activa)' : ''}</span>
          </button>
        </div>
      </section>

      {/* Main Split Workspace: Chat + Presence + Video */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        {/* Chat Column */}
        <section
          className={`${
            mobileView === 'chat' ? 'flex' : 'hidden lg:flex'
          } h-[560px] flex-col overflow-hidden rounded-xl border border-slate-200 bg-white ${
            videoActive ? 'lg:col-span-5' : 'lg:col-span-8'
          }`}
        >
          {/* Online Participants Strip */}
          <div className="flex items-center justify-between gap-2 border-b border-slate-200 bg-slate-50 px-4 py-2.5 text-xs">
            <div className="flex items-center gap-2 font-semibold text-slate-800">
              <Users className="h-4 w-4 text-sky-700" />
              <span>Conectados en sala: {participants.length}</span>
            </div>
            <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-600">
              {participants.slice(0, 4).map((p) => (
                <span key={p.clientId}>
                  {p.userName} ({p.deviceType}
                  {p.inVideoCall ? ' · En video' : ''})
                </span>
              ))}
            </div>
          </div>

          {/* Message Feed */}
          <div className="flex-1 space-y-2.5 overflow-y-auto bg-slate-50/40 p-4">
            {messages.map((msg) => {
              const isMine = msg.senderId === stableClientId;
              const isSystem = msg.kind === 'system';
              const linkedWo = msg.otRef
                ? workOrders.find((w) => w.otCode === msg.otRef)
                : undefined;

              if (isSystem) {
                return (
                  <div
                    key={msg.id}
                    className="rounded-lg border border-slate-200 bg-slate-100 px-3 py-2 text-center text-[11px] text-slate-600"
                  >
                    {msg.text}
                  </div>
                );
              }

              return (
                <div
                  key={msg.id}
                  className={`flex flex-col ${isMine ? 'items-end' : 'items-start'}`}
                >
                  <div
                    className={`max-w-[85%] rounded-xl px-3.5 py-2.5 text-xs ${
                      msg.kind === 'call_invite'
                        ? 'border border-emerald-300 bg-emerald-50 text-emerald-950'
                        : isMine
                          ? 'bg-sky-700 text-white'
                          : 'border border-slate-200 bg-white text-slate-900'
                    }`}
                  >
                    <div
                      className={`mb-1 flex items-center gap-2 text-[10px] font-semibold ${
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

                    <p className="whitespace-pre-wrap leading-relaxed">{msg.text}</p>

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
                  </div>
                </div>
              );
            })}
            <div ref={messagesEndRef} />
          </div>

          {/* Message Composer */}
          <form
            onSubmit={(e) => void handleSendMessage(e)}
            className="border-t border-slate-200 bg-white p-3"
          >
            <div className="mb-2 flex flex-wrap items-center gap-2">
              <select
                value={draftTankRef}
                onChange={(e) => setDraftTankRef(e.target.value as TankId | '')}
                aria-label="Referenciar tanque"
                className="rounded border border-slate-300 bg-slate-50 px-2 py-1 text-[11px] font-semibold text-slate-700"
              >
                <option value="">Tanque (opcional)</option>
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
                className="max-w-[200px] rounded border border-slate-300 bg-slate-50 px-2 py-1 font-mono text-[11px] text-slate-700"
              >
                <option value="">Vincular OT (opcional)</option>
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
                <span>Convocar Videollamada</span>
              </button>
            </div>

            <div className="flex items-center gap-2">
              <input
                type="text"
                value={draftText}
                onChange={(e) => setDraftText(e.target.value)}
                placeholder="Escriba un mensaje para la cuadrilla..."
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
          } h-[560px] flex-col overflow-hidden rounded-xl border border-slate-200 bg-slate-900 text-white ${
            videoActive ? 'lg:col-span-7' : 'lg:col-span-4'
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 px-4 py-2.5">
            <div className="flex items-center gap-2 text-xs font-bold">
              <Video className="h-4 w-4 text-sky-400" />
              <span>
                {videoMode === 'jitsi'
                  ? 'Videollamada Grupal Jitsi Meet (WebRTC)'
                  : 'Sala WebRTC P2P Directa'}
              </span>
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
                Jitsi Meet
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
                WebRTC P2P
              </button>
            </div>
          </div>

          {!videoActive ? (
            <div className="flex flex-1 flex-col items-center justify-center p-6 text-center">
              <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-slate-800 text-sky-400">
                <Video className="h-7 w-7" />
              </div>
              <h4 className="mt-3 text-sm font-bold text-white">
                Coordinación por Video en Vivo ({activeRoomTitle})
              </h4>
              <p className="mt-1.5 max-w-sm text-xs leading-relaxed text-slate-300">
                Inicie una videollamada gratuita integrada con Jitsi Meet (compatible con cualquier Android, iPhone o PC sin instalar cuenta) o use WebRTC P2P directo dentro del servidor.
              </p>

              <div className="mt-4 flex flex-wrap justify-center gap-2 text-[11px] text-slate-300">
                <label className="inline-flex items-center gap-1.5">
                  <input
                    type="checkbox"
                    checked={jitsiStartAudioMuted}
                    onChange={(e) => setJitsiStartAudioMuted(e.target.checked)}
                  />
                  Entrar silenciado
                </label>
                <label className="inline-flex items-center gap-1.5">
                  <input
                    type="checkbox"
                    checked={jitsiStartVideoMuted}
                    onChange={(e) => setJitsiStartVideoMuted(e.target.checked)}
                  />
                  Entrar sin cámara
                </label>
              </div>

              <div className="mt-5 flex flex-wrap justify-center gap-2">
                <button
                  type="button"
                  onClick={() => handleToggleCall('jitsi')}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-2.5 text-xs font-bold text-white hover:bg-emerald-500"
                >
                  <Video className="h-4 w-4" />
                  <span>Iniciar Jitsi Meet aquí</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleToggleCall('webrtc_p2p')}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800 px-4 py-2.5 text-xs font-bold text-white hover:bg-slate-700"
                >
                  <Radio className="h-4 w-4 text-sky-400" />
                  <span>Iniciar WebRTC P2P</span>
                </button>
              </div>
            </div>
          ) : videoMode === 'jitsi' ? (
            <div className="flex flex-1 flex-col">
              <div className="flex items-center justify-between gap-2 bg-slate-950 px-3 py-1.5 text-[11px] text-slate-300">
                <span className="truncate font-mono">Sala Jitsi: {jitsiRoomSlug}</span>
                <div className="flex items-center gap-2">
                  <a
                    href={`https://meet.jit.si/${encodeURIComponent(jitsiRoomSlug)}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-sky-400 hover:underline"
                  >
                    <ExternalLink className="h-3 w-3" />
                    <span>Abrir en app móvil</span>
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

              <div className="grid flex-1 grid-cols-1 gap-2 overflow-y-auto p-3 sm:grid-cols-2">
                <div className="relative flex min-h-[180px] items-center justify-center overflow-hidden rounded-lg border border-slate-700 bg-slate-950">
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
                  <div className="flex min-h-[180px] items-center justify-center rounded-lg border border-dashed border-slate-700 p-4 text-center text-xs text-slate-400">
                    Esperando a otros miembros de la cuadrilla en WebRTC P2P. Comparte el QR móvil para conectar otro teléfono o PC.
                  </div>
                )}
              </div>

              <div className="flex flex-wrap items-center justify-center gap-2 border-t border-slate-800 bg-slate-950 p-3">
                <button
                  type="button"
                  onClick={() => {
                    const next = !micMuted;
                    localStreamRef.current?.getAudioTracks().forEach((t) => {
                      t.enabled = !next;
                    });
                    setMicMuted(next);
                  }}
                  className={`inline-flex items-center gap-1 rounded-lg px-3 py-2 text-xs font-semibold ${
                    micMuted ? 'bg-rose-700 text-white' : 'bg-slate-800 text-slate-100'
                  }`}
                >
                  {micMuted ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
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
                  className={`inline-flex items-center gap-1 rounded-lg px-3 py-2 text-xs font-semibold ${
                    camOff ? 'bg-rose-700 text-white' : 'bg-slate-800 text-slate-100'
                  }`}
                >
                  {camOff ? <CameraOff className="h-4 w-4" /> : <Camera className="h-4 w-4" />}
                  <span>{camOff ? 'Activar Cám' : 'Apagar Cám'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    const nextFacing = facingMode === 'user' ? 'environment' : 'user';
                    setFacingMode(nextFacing);
                    void startP2pCall(nextFacing, false);
                  }}
                  className="inline-flex items-center gap-1 rounded-lg bg-slate-800 px-3 py-2 text-xs font-semibold text-slate-100"
                >
                  <Camera className="h-4 w-4" />
                  <span>Rotar Cám</span>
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
                      className="inline-flex items-center gap-1 rounded-lg bg-slate-800 px-3 py-2 text-xs font-semibold text-slate-100"
                    >
                      <MonitorUp className="h-4 w-4" />
                      <span>Pantalla</span>
                    </button>
                  )}

                <button
                  type="button"
                  onClick={() => handleToggleCall('webrtc_p2p')}
                  className="inline-flex items-center gap-1 rounded-lg bg-rose-700 px-3 py-2 text-xs font-bold text-white"
                >
                  <PhoneOff className="h-4 w-4" />
                  <span>Colgar</span>
                </button>
              </div>
            </div>
          )}
        </section>
      </div>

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
                  Unir Dispositivo Móvil por QR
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
                Escanee este código desde cualquier teléfono Android o iPhone para ingresar al chat en tiempo real y videollamada grupal sin costo.
              </p>
              <div className="flex flex-col gap-2">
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
    <div className="relative flex min-h-[180px] items-center justify-center overflow-hidden rounded-lg border border-slate-700 bg-slate-950">
      <video ref={ref} autoPlay playsInline className="h-full w-full object-cover" />
      <span className="absolute bottom-2 left-2 rounded bg-black/70 px-2 py-0.5 text-[11px] font-semibold text-white">
        {userName}
      </span>
    </div>
  );
}
