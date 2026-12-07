import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import {
  CheckCircle2,
  Download,
  Edit3,
  Film,
  Loader2,
  Music,
  Pause,
  Play,
  RotateCcw,
  Sparkles,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {
  BrochureActivitySection,
  BrochureProfileConfig,
} from '../../utils/brochureDataAndStorage';
import { getOfficialLogoDataUrl } from '../../utils/officialLogoAsset';
import {
  CountdownSynthController,
  startCountdownSynth,
} from '../../utils/finalCountdownAudioSynth';

export interface BrochurePromoVideo3DStudioProps {
  profile: BrochureProfileConfig;
  activities: BrochureActivitySection[];
  resolvedImages: Record<string, string>;
}

type TechThemeId = 'cyan_holo' | 'petrol_neon' | 'amber_gold' | 'emerald_tech';

interface TechTheme {
  id: TechThemeId;
  label: string;
  bgHex: number;
  bgCss: string;
  accentHex: number;
  accentCss: string;
  secondaryHex: number;
  gridHex: number;
}

const TECH_THEMES: TechTheme[] = [
  {
    id: 'cyan_holo',
    label: 'Cian Holográfico',
    bgHex: 0x050b18,
    bgCss: '#050b18',
    accentHex: 0x0ea5e9,
    accentCss: '#38bdf8',
    secondaryHex: 0xf59e0b,
    gridHex: 0x0c4a6e,
  },
  {
    id: 'petrol_neon',
    label: 'Azul Petrolero Neon',
    bgHex: 0x071326,
    bgCss: '#071326',
    accentHex: 0x3b82f6,
    accentCss: '#60a5fa',
    secondaryHex: 0xeab308,
    gridHex: 0x1e3a8a,
  },
  {
    id: 'amber_gold',
    label: 'Ámbar & Acero',
    bgHex: 0x110d08,
    bgCss: '#110d08',
    accentHex: 0xf59e0b,
    accentCss: '#fbbf24',
    secondaryHex: 0x38bdf8,
    gridHex: 0x78350f,
  },
  {
    id: 'emerald_tech',
    label: 'Esmeralda Industrial',
    bgHex: 0x041510,
    bgCss: '#041510',
    accentHex: 0x10b981,
    accentCss: '#34d399',
    secondaryHex: 0xfbbf24,
    gridHex: 0x064e3b,
  },
];

interface EditableVideoScene {
  id: string;
  orderNumber: string;
  title: string;
  subtitle: string;
  tags: string;
  imageUrl: string;
  enabled: boolean;
}

const TOTAL_DURATION_SEC = 20;

export function BrochurePromoVideo3DStudio({
  profile,
  activities,
  resolvedImages,
}: BrochurePromoVideo3DStudioProps) {
  const [showEditor, setShowEditor] = useState<boolean>(true);
  const [themeId, setThemeId] = useState<TechThemeId>('cyan_holo');
  const [rotationSpeed, setRotationSpeed] = useState<'elegante' | 'dinamica' | 'turbo'>('dinamica');
  const [musicEnabled, setMusicEnabled] = useState<boolean>(true);
  const [musicVolume, setMusicVolume] = useState<number>(0.7);
  const [muted, setMuted] = useState<boolean>(false);

  const [heroHeadline, setHeroHeadline] = useState<string>(profile.companyName);
  const [heroTagline, setHeroTagline] = useState<string>(
    'SOLUCIONES INTEGRALES PARA LA INDUSTRIA PETROLERA E INDUSTRIAL'
  );
  const [closingCta, setClosingCta] = useState<string>(
    `RIF: ${profile.rif} · ${profile.contactEmail} · ${profile.contactPhone}`
  );

  const [scenes, setScenes] = useState<EditableVideoScene[]>(() =>
    activities.map((a) => ({
      id: a.id,
      orderNumber: a.orderNumber,
      title: a.title,
      subtitle: a.subtitle,
      tags: a.normativeTags,
      imageUrl: resolvedImages[a.id] || a.defaultImageUrl,
      enabled: true,
    }))
  );

  // Sync latest brochure photos when resolvedImages change
  useEffect(() => {
    setScenes((prev) =>
      prev.map((sc) => ({
        ...sc,
        imageUrl: resolvedImages[sc.id] || sc.imageUrl,
      }))
    );
  }, [resolvedImages]);

  const activeScenes = useMemo(() => scenes.filter((s) => s.enabled), [scenes]);
  const activeTheme = useMemo(
    () => TECH_THEMES.find((t) => t.id === themeId) ?? TECH_THEMES[0],
    [themeId]
  );

  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [currentTime, setCurrentTime] = useState<number>(0);
  const [isRecording, setIsRecording] = useState<boolean>(false);
  const [exportMessage, setExportMessage] = useState<string | null>(null);

  const mountRef = useRef<HTMLDivElement | null>(null);
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
  const timeRef = useRef<number>(0);
  const playingRef = useRef<boolean>(false);
  const synthRef = useRef<CountdownSynthController | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const hudCanvasRef = useRef<HTMLCanvasElement | null>(null);

  playingRef.current = isPlaying;

  // Determine current phase & active service at time t
  const getTimelineSnapshot = useCallback(
    (t: number) => {
      if (t < 3.2 || activeScenes.length === 0) {
        return {
          phase: 'intro' as const,
          activeIndex: -1,
          localProgress: t / 3.2,
          scene: null as EditableVideoScene | null,
        };
      }
      if (t >= 17.0) {
        return {
          phase: 'outro' as const,
          activeIndex: -1,
          localProgress: (t - 17.0) / 3.0,
          scene: null as EditableVideoScene | null,
        };
      }
      const showcaseWindow = 17.0 - 3.2; // 13.8s
      const perScene = showcaseWindow / activeScenes.length;
      const idx = Math.min(
        activeScenes.length - 1,
        Math.floor((t - 3.2) / perScene)
      );
      const localProgress = ((t - 3.2) - idx * perScene) / perScene;
      return {
        phase: 'services' as const,
        activeIndex: idx,
        localProgress,
        scene: activeScenes[idx],
      };
    },
    [activeScenes]
  );

  const stopSynth = useCallback(() => {
    if (synthRef.current) {
      synthRef.current.stop();
      synthRef.current = null;
    }
  }, []);

  useEffect(() => {
    if (synthRef.current) {
      synthRef.current.setMuted(muted || !musicEnabled);
    }
  }, [muted, musicEnabled]);

  // Draw synchronized kinetic corporate HUD onto 1280x720 canvas (for both UI preview and WebM export)
  const drawHudFrame = useCallback(
    (ctx: CanvasRenderingContext2D, width: number, height: number, t: number) => {
      ctx.clearRect(0, 0, width, height);
      const snap = getTimelineSnapshot(t);

      // Top telemetry bar
      ctx.fillStyle = 'rgba(5, 11, 24, 0.72)';
      ctx.fillRect(0, 0, width, 54);
      ctx.fillStyle = activeTheme.accentCss;
      ctx.fillRect(0, 52, width, 2);

      ctx.fillStyle = '#f8fafc';
      ctx.font = '700 15px system-ui, -apple-system, sans-serif';
      ctx.fillText(`${heroHeadline.toUpperCase()}  ·  RIF: ${profile.rif}`, 28, 33);

      // Right timecode badge
      const timeLabel = `${t.toFixed(1)}s / ${TOTAL_DURATION_SEC}.0s`;
      ctx.fillStyle = activeTheme.accentCss;
      ctx.font = '700 14px ui-monospace, SFMono-Regular, monospace';
      const tw = ctx.measureText(timeLabel).width;
      ctx.fillText(timeLabel, width - tw - 28, 33);

      // Bottom kinetic title card
      const barH = 128;
      const barY = height - barH - 22;
      ctx.fillStyle = 'rgba(5, 11, 24, 0.82)';
      ctx.fillRect(28, barY, width - 56, barH);
      ctx.fillStyle = activeTheme.accentCss;
      ctx.fillRect(28, barY, 6, barH);

      if (snap.phase === 'intro') {
        ctx.fillStyle = activeTheme.accentCss;
        ctx.font = '700 14px system-ui, sans-serif';
        ctx.fillText('PRESENTACIÓN CORPORATIVA 3D · TECNOLOGÍA E INGENIERÍA', 52, barY + 34);

        ctx.fillStyle = '#ffffff';
        ctx.font = '800 32px system-ui, sans-serif';
        ctx.fillText(heroHeadline, 52, barY + 74);

        ctx.fillStyle = '#cbd5e1';
        ctx.font = '500 16px system-ui, sans-serif';
        ctx.fillText(heroTagline.slice(0, 92), 52, barY + 104);
      } else if (snap.phase === 'services' && snap.scene) {
        ctx.fillStyle = activeTheme.accentCss;
        ctx.font = '700 14px ui-monospace, monospace';
        ctx.fillText(
          `ACTIVIDAD ${snap.scene.orderNumber} / 0${activeScenes.length}  ·  ${snap.scene.tags.slice(0, 58)}`,
          52,
          barY + 32
        );

        ctx.fillStyle = '#ffffff';
        ctx.font = '800 28px system-ui, sans-serif';
        ctx.fillText(snap.scene.title.slice(0, 56), 52, barY + 70);

        ctx.fillStyle = '#e2e8f0';
        ctx.font = '500 16px system-ui, sans-serif';
        ctx.fillText(snap.scene.subtitle.slice(0, 95), 52, barY + 102);
      } else {
        ctx.fillStyle = activeTheme.accentCss;
        ctx.font = '700 14px system-ui, sans-serif';
        ctx.fillText('CALIDAD CERTIFICADA · TANQUES PD GUATIRE · CONTRATO 4600141942', 52, barY + 32);

        ctx.fillStyle = '#ffffff';
        ctx.font = '800 30px system-ui, sans-serif';
        ctx.fillText(heroHeadline, 52, barY + 72);

        ctx.fillStyle = '#fde68a';
        ctx.font = '700 17px system-ui, sans-serif';
        ctx.fillText(closingCta.slice(0, 95), 52, barY + 104);
      }

      // Bottom slim progress bar
      const pct = Math.min(1, Math.max(0, t / TOTAL_DURATION_SEC));
      ctx.fillStyle = 'rgba(255,255,255,0.14)';
      ctx.fillRect(28, height - 14, width - 56, 4);
      ctx.fillStyle = activeTheme.accentCss;
      ctx.fillRect(28, height - 14, (width - 56) * pct, 4);
    },
    [activeScenes.length, activeTheme.accentCss, closingCta, getTimelineSnapshot, heroHeadline, heroTagline, profile.rif]
  );

  // Initialize Three.js 3D Technological Stage
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: 'high-performance',
      preserveDrawingBuffer: true,
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;

    const gl = renderer.getContext();
    const dbg = gl.getExtension('WEBGL_debug_renderer_info');
    const gpuStr = dbg ? String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL)) : '';
    const isSoftwareGl = /SwiftShader|llvmpipe|Microsoft Basic Render/i.test(gpuStr);
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));

    const width = container.clientWidth || 960;
    const height = container.clientHeight || 540;
    renderer.setSize(width, height, false);
    renderer.domElement.className = 'block h-full w-full';
    container.innerHTML = '';
    container.appendChild(renderer.domElement);
    rendererRef.current = renderer;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(activeTheme.bgHex);
    scene.fog = new THREE.FogExp2(activeTheme.bgHex, 0.042);

    const pmrem = new THREE.PMREMGenerator(renderer);
    const roomEnv = new RoomEnvironment();
    const envTarget = pmrem.fromScene(roomEnv, 0.04);
    scene.environment = envTarget.texture;
    roomEnv.dispose();

    const camera = new THREE.PerspectiveCamera(44, width / height, 0.1, 120);
    camera.position.set(0, 0.7, 9.2);

    // Three-point studio + holographic accent lighting
    const ambient = new THREE.AmbientLight(0xffffff, 0.45);
    scene.add(ambient);

    const keyLight = new THREE.DirectionalLight(0xffffff, 2.2);
    keyLight.position.set(5, 8, 7);
    scene.add(keyLight);

    const rimLight = new THREE.PointLight(activeTheme.accentHex, 18, 26);
    rimLight.position.set(-4.5, 2.5, 4);
    scene.add(rimLight);

    const warmFill = new THREE.PointLight(activeTheme.secondaryHex, 10, 24);
    warmFill.position.set(4.5, -2.0, 4);
    scene.add(warmFill);

    // Track disposable resources
    const disposables: Array<{ dispose: () => void }> = [];
    const track = <T extends { dispose: () => void }>(res: T): T => {
      disposables.push(res);
      return res;
    };

    // High-Tech Horizon Grid Floor
    const grid = new THREE.GridHelper(40, 40, activeTheme.accentHex, activeTheme.gridHex);
    grid.position.y = -2.6;
    scene.add(grid);

    // Subtle Starfield / Tech Data Particles
    const particleCount = 260;
    const pPos = new Float32Array(particleCount * 3);
    for (let i = 0; i < particleCount; i += 1) {
      pPos[i * 3] = (Math.random() - 0.5) * 28;
      pPos[i * 3 + 1] = (Math.random() - 0.35) * 14;
      pPos[i * 3 + 2] = (Math.random() - 0.5) * 24 - 2;
    }
    const pGeo = track(new THREE.BufferGeometry());
    pGeo.setAttribute('position', new THREE.BufferAttribute(pPos, 3));
    const pMat = track(
      new THREE.PointsMaterial({
        color: activeTheme.accentHex,
        size: 0.08,
        transparent: true,
        opacity: 0.75,
      })
    );
    const stars = new THREE.Points(pGeo, pMat);
    scene.add(stars);

    // 3D Extruded Corporate Emblem (Hero Centerpiece)
    const logoGroup = new THREE.Group();
    scene.add(logoGroup);

    // Beveled Octagonal Metallic Shield
    const shieldShape = new THREE.Shape();
    const shieldW = 2.05;
    const shieldH = 1.25;
    const cham = 0.24;
    shieldShape.moveTo(-shieldW + cham, -shieldH);
    shieldShape.lineTo(shieldW - cham, -shieldH);
    shieldShape.lineTo(shieldW, -shieldH + cham);
    shieldShape.lineTo(shieldW, shieldH - cham);
    shieldShape.lineTo(shieldW - cham, shieldH);
    shieldShape.lineTo(-shieldW + cham, shieldH);
    shieldShape.lineTo(-shieldW, shieldH - cham);
    shieldShape.lineTo(-shieldW, -shieldH + cham);
    shieldShape.closePath();

    const shieldGeo = track(
      new THREE.ExtrudeGeometry(shieldShape, {
        depth: 0.34,
        bevelEnabled: true,
        bevelThickness: 0.08,
        bevelSize: 0.08,
        bevelSegments: 3,
      })
    );
    shieldGeo.center();

    const metalFrameMat = track(
      new THREE.MeshStandardMaterial({
        color: 0xe2e8f0,
        metalness: 0.9,
        roughness: 0.16,
      })
    );
    const shieldMesh = new THREE.Mesh(shieldGeo, metalFrameMat);
    logoGroup.add(shieldMesh);

    // Front & Back crisp logo plates
    const texLoader = new THREE.TextureLoader();
    const logoTex = track(texLoader.load(getOfficialLogoDataUrl()));
    logoTex.colorSpace = THREE.SRGBColorSpace;
    logoTex.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());

    const faceGeo = track(new THREE.PlaneGeometry(3.6, 1.95));
    const faceMat = track(
      new THREE.MeshBasicMaterial({
        map: logoTex,
        side: THREE.FrontSide,
      })
    );
    const frontFace = new THREE.Mesh(faceGeo, faceMat);
    frontFace.position.z = 0.26;
    logoGroup.add(frontFace);

    const backFace = new THREE.Mesh(faceGeo, faceMat);
    backFace.rotation.y = Math.PI;
    backFace.position.z = -0.26;
    logoGroup.add(backFace);

    // 3 Holographic Orbital Rings around the 3D Logo
    const ringMat1 = track(
      new THREE.MeshStandardMaterial({
        color: activeTheme.accentHex,
        emissive: activeTheme.accentHex,
        emissiveIntensity: 1.2,
        metalness: 0.7,
        roughness: 0.2,
      })
    );
    const ringMat2 = track(
      new THREE.MeshStandardMaterial({
        color: activeTheme.secondaryHex,
        emissive: activeTheme.secondaryHex,
        emissiveIntensity: 0.85,
        metalness: 0.75,
        roughness: 0.25,
      })
    );

    const ring1 = new THREE.Mesh(track(new THREE.TorusGeometry(2.7, 0.035, 16, 96)), ringMat1);
    const ring2 = new THREE.Mesh(track(new THREE.TorusGeometry(3.1, 0.025, 16, 96)), ringMat2);
    const ring3 = new THREE.Mesh(track(new THREE.TorusGeometry(3.45, 0.02, 12, 96)), ringMat1);
    ring1.rotation.x = Math.PI / 3;
    ring2.rotation.y = Math.PI / 4;
    ring3.rotation.x = -Math.PI / 5;
    logoGroup.add(ring1, ring2, ring3);

    // Orbiting Tech Data Nodes
    const nodeGeo = track(new THREE.OctahedronGeometry(0.11, 0));
    const nodes: THREE.Mesh[] = [];
    for (let i = 0; i < 6; i += 1) {
      const nMesh = new THREE.Mesh(nodeGeo, i % 2 === 0 ? ringMat1 : ringMat2);
      nodes.push(nMesh);
      logoGroup.add(nMesh);
    }

    // 3D Service Photo Screens (one per enabled service)
    const serviceGroup = new THREE.Group();
    scene.add(serviceGroup);

    const cardFrameGeo = track(new THREE.BoxGeometry(4.5, 2.75, 0.14));
    const cardPhotoGeo = track(new THREE.PlaneGeometry(4.26, 2.52));
    const cardFrameMat = track(
      new THREE.MeshStandardMaterial({
        color: 0x0f172a,
        metalness: 0.85,
        roughness: 0.25,
      })
    );

    const cardMeshes: Array<{ group: THREE.Group; glowBorder: THREE.Mesh }> = activeScenes.map(
      (sc) => {
        const g = new THREE.Group();
        const frame = new THREE.Mesh(cardFrameGeo, cardFrameMat);
        g.add(frame);

        const glowGeo = track(new THREE.BoxGeometry(4.58, 2.83, 0.06));
        const glowMat = track(
          new THREE.MeshBasicMaterial({
            color: activeTheme.accentHex,
            transparent: true,
            opacity: 0.55,
          })
        );
        const glowBorder = new THREE.Mesh(glowGeo, glowMat);
        glowBorder.position.z = -0.02;
        g.add(glowBorder);

        const tex = track(texLoader.load(sc.imageUrl));
        tex.colorSpace = THREE.SRGBColorSpace;
        tex.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
        const photoMat = track(new THREE.MeshBasicMaterial({ map: tex }));
        const photoPlane = new THREE.Mesh(cardPhotoGeo, photoMat);
        photoPlane.position.z = 0.08;
        g.add(photoPlane);

        serviceGroup.add(g);
        return { group: g, glowBorder };
      }
    );

    const speedMult =
      rotationSpeed === 'elegante' ? 0.65 : rotationSpeed === 'turbo' ? 1.65 : 1.05;

    let rafId = 0;
    let lastTs = performance.now();

    const renderAtTime = (t: number) => {
      const snap = getTimelineSnapshot(t);

      // Animate stars & orbital rings
      stars.rotation.y = t * 0.03;
      ring1.rotation.z = t * 0.55 * speedMult;
      ring1.rotation.y = Math.sin(t * 0.6) * 0.45;
      ring2.rotation.x = t * 0.4 * speedMult;
      ring2.rotation.z = -t * 0.35;
      ring3.rotation.y = -t * 0.5 * speedMult;

      nodes.forEach((n, idx) => {
        const angle = t * 0.9 * speedMult + (idx * Math.PI * 2) / nodes.length;
        n.position.set(
          Math.cos(angle) * 3.15,
          Math.sin(angle * 1.4) * 0.85,
          Math.sin(angle) * 2.2
        );
        n.rotation.y = t * 2.0;
      });

      if (snap.phase === 'intro') {
        const p = Math.min(1, t / 3.2);
        const ease = 1 - Math.pow(1 - p, 3);
        logoGroup.position.set(0, 0.35, 0);
        logoGroup.scale.setScalar(0.55 + ease * 0.6);
        logoGroup.rotation.y = (1 - ease) * Math.PI * 2 + Math.sin(t * 1.1) * 0.14;
        logoGroup.rotation.x = Math.sin(t * 0.7) * 0.07;

        cardMeshes.forEach((cm, idx) => {
          const ang = (idx / Math.max(1, cardMeshes.length)) * Math.PI * 2 + t * 0.3;
          cm.group.position.set(Math.cos(ang) * 11, 0.5, Math.sin(ang) * 11 - 8);
          cm.group.scale.setScalar(0.35);
          cm.group.lookAt(0, 0.5, 9);
        });

        camera.position.set(Math.sin(t * 0.5) * 0.7, 0.7, 9.6 - ease * 1.3);
        camera.lookAt(0, 0.25, 0);
      } else if (snap.phase === 'services') {
        // Move 3D logo smoothly to top-left/back emblem orbit while active photo frame takes hero focus
        logoGroup.position.set(-4.35, 2.05, -2.2);
        logoGroup.scale.setScalar(0.46);
        logoGroup.rotation.y = t * 0.85 * speedMult;
        logoGroup.rotation.x = Math.sin(t * 1.2) * 0.1;

        cardMeshes.forEach((cm, idx) => {
          const isFocus = idx === snap.activeIndex;
          if (isFocus) {
            const p = snap.localProgress;
            const popScale = p < 0.15 ? 0.6 + (p / 0.15) * 0.48 : 1.08 + Math.sin(p * Math.PI) * 0.04;
            cm.group.position.lerp(new THREE.Vector3(0.4, 0.45, 2.1), 0.18);
            cm.group.scale.setScalar(popScale);
            cm.group.rotation.y = Math.sin((p - 0.5) * Math.PI) * 0.16;
            cm.group.rotation.x = Math.cos(t * 1.1) * 0.03;
            (cm.glowBorder.material as THREE.MeshBasicMaterial).opacity = 0.85;
          } else {
            const relIdx = idx - snap.activeIndex;
            const targetPos = new THREE.Vector3(
              relIdx * 5.6 + 1.5,
              -0.2 + Math.sin(t + idx) * 0.25,
              -5.5 - Math.abs(relIdx) * 2.2
            );
            cm.group.position.lerp(targetPos, 0.12);
            cm.group.scale.setScalar(0.55);
            cm.group.rotation.y = -relIdx * 0.25;
            (cm.glowBorder.material as THREE.MeshBasicMaterial).opacity = 0.25;
          }
        });

        camera.position.lerp(new THREE.Vector3(0.15, 0.65, 8.6), 0.08);
        camera.lookAt(0.2, 0.35, 0);
      } else {
        // Grand Finale Lockup (17.0s -> 20.0s)
        const p = Math.min(1, (t - 17.0) / 3.0);
        const ease = 1 - Math.pow(1 - p, 3);
        logoGroup.position.lerp(new THREE.Vector3(0, 0.42, 0.4), 0.14);
        logoGroup.scale.setScalar(1.0 + ease * 0.22);
        logoGroup.rotation.y = (1 - ease) * Math.PI * 1.5 + Math.sin(t * 1.4) * 0.08;
        logoGroup.rotation.x = 0;

        cardMeshes.forEach((cm, idx) => {
          const ang = (idx / Math.max(1, cardMeshes.length)) * Math.PI * 2 + t * 0.45;
          cm.group.position.lerp(
            new THREE.Vector3(Math.cos(ang) * 7.5, 0.4, Math.sin(ang) * 5.5 - 5.2),
            0.09
          );
          cm.group.scale.setScalar(0.45);
          cm.group.lookAt(0, 0.4, 9);
        });

        camera.position.lerp(new THREE.Vector3(0, 0.6, 8.3), 0.1);
        camera.lookAt(0, 0.3, 0);
      }

      renderer.render(scene, camera);

      // Update synced HUD overlay canvas
      const hud = hudCanvasRef.current;
      if (hud) {
        const ctx = hud.getContext('2d');
        if (ctx) {
          drawHudFrame(ctx, hud.width, hud.height, t);
        }
      }
    };

    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - lastTs) / 1000);
      lastTs = now;

      if (playingRef.current) {
        const nextT = timeRef.current + dt;
        if (nextT >= TOTAL_DURATION_SEC) {
          timeRef.current = TOTAL_DURATION_SEC;
          setCurrentTime(TOTAL_DURATION_SEC);
          playingRef.current = false;
          setIsPlaying(false);
          stopSynth();
        } else {
          timeRef.current = nextT;
          setCurrentTime(nextT);
        }
      }

      renderAtTime(timeRef.current);
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);

    const handleResize = () => {
      if (!container) return;
      const w = container.clientWidth || 960;
      const h = container.clientHeight || 540;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h, false);
    };
    window.addEventListener('resize', handleResize);

    return () => {
      window.removeEventListener('resize', handleResize);
      cancelAnimationFrame(rafId);
      disposables.forEach((d) => d.dispose());
      envTarget.dispose();
      pmrem.dispose();
      renderer.dispose();
      rendererRef.current = null;
    };
  }, [activeScenes, activeTheme, drawHudFrame, getTimelineSnapshot, rotationSpeed, stopSynth]);

  // Stop synth cleanly on unmount
  useEffect(() => {
    return () => {
      stopSynth();
    };
  }, [stopSynth]);

  const handleTogglePlay = () => {
    if (isRecording) return;
    if (isPlaying) {
      setIsPlaying(false);
      stopSynth();
      return;
    }
    const startAt = timeRef.current >= TOTAL_DURATION_SEC - 0.1 ? 0 : timeRef.current;
    timeRef.current = startAt;
    setCurrentTime(startAt);
    if (musicEnabled) {
      stopSynth();
      synthRef.current = startCountdownSynth({
        muted,
        volume: musicVolume,
        startAtSec: startAt,
      });
    }
    setIsPlaying(true);
  };

  const handleRestart = () => {
    if (isRecording) return;
    stopSynth();
    timeRef.current = 0;
    setCurrentTime(0);
    if (musicEnabled) {
      synthRef.current = startCountdownSynth({
        muted,
        volume: musicVolume,
        startAtSec: 0,
      });
    }
    setIsPlaying(true);
  };

  const handleScrub = (val: number) => {
    if (isRecording) return;
    stopSynth();
    setIsPlaying(false);
    timeRef.current = val;
    setCurrentTime(val);
  };

  const handleRecordAndDownloadWebm = async () => {
    const webglCanvas = rendererRef.current?.domElement;
    if (!webglCanvas || typeof MediaRecorder === 'undefined') {
      setExportMessage('Tu navegador no soporta grabación de video MediaRecorder.');
      return;
    }

    stopSynth();
    setIsRecording(true);
    setExportMessage('Grabando video 3D de 20 segundos con audio "The Final Countdown"...');
    timeRef.current = 0;
    setCurrentTime(0);

    // Offscreen 1280x720 compositor combining WebGL 3D + Crisp Corporate HUD
    const compCanvas = document.createElement('canvas');
    compCanvas.width = 1280;
    compCanvas.height = 720;
    const compCtx = compCanvas.getContext('2d');
    if (!compCtx) {
      setIsRecording(false);
      setExportMessage('No se pudo inicializar el compositor de video.');
      return;
    }

    const synth = startCountdownSynth({
      muted,
      volume: musicVolume,
      captureStream: true,
      startAtSec: 0,
    });
    synthRef.current = synth;

    const videoStream = compCanvas.captureStream(30);
    const tracks: MediaStreamTrack[] = [...videoStream.getVideoTracks()];
    if (synth.stream) {
      synth.stream.getAudioTracks().forEach((tr) => tracks.push(tr));
    }
    const combinedStream = new MediaStream(tracks);

    const mimeCandidates = [
      'video/webm;codecs=vp9,opus',
      'video/webm;codecs=vp8,opus',
      'video/webm',
    ];
    const chosenMime =
      mimeCandidates.find((m) => MediaRecorder.isTypeSupported(m)) || 'video/webm';

    const chunks: BlobPart[] = [];
    const recorder = new MediaRecorder(combinedStream, {
      mimeType: chosenMime,
      videoBitsPerSecond: 4_500_000,
    });
    recorderRef.current = recorder;

    recorder.ondataavailable = (ev) => {
      if (ev.data && ev.data.size > 0) chunks.push(ev.data);
    };

    recorder.onstop = () => {
      const blob = new Blob(chunks, { type: chosenMime });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `Video_Corporativo_3D_20s_${profile.companyName.replace(/[^a-zA-Z0-9]+/g, '_')}.webm`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      window.setTimeout(() => URL.revokeObjectURL(url), 1800);
      setIsRecording(false);
      setIsPlaying(false);
      stopSynth();
      setExportMessage('Video 3D de 20 segundos descargado (.webm con audio sincronizado).');
    };

    setIsPlaying(true);
    recorder.start(250);

    // Composite frame loop at ~30fps for exact 20.0s
    const drawCompositeLoop = () => {
      if (!recorderRef.current || recorderRef.current.state !== 'recording') return;
      compCtx.drawImage(webglCanvas, 0, 0, compCanvas.width, compCanvas.height);
      drawHudFrame(compCtx, compCanvas.width, compCanvas.height, timeRef.current);

      if (timeRef.current >= TOTAL_DURATION_SEC - 0.04) {
        recorder.stop();
        return;
      }
      requestAnimationFrame(drawCompositeLoop);
    };
    requestAnimationFrame(drawCompositeLoop);
  };

  return (
    <section className="space-y-4 rounded-2xl border border-slate-300 bg-white p-5 shadow-xs">
      {/* Top Studio Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-4">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-slate-900 text-sky-400">
            <Film className="h-5 w-5" />
          </div>
          <div>
            <h3 className="text-base font-extrabold text-slate-900">
              Video Promocional 3D Tecnológico (20 Segundos) · The Final Countdown
            </h3>
            <p className="text-xs text-slate-600">
              Logo corporativo en 3D extruido, anillos holográficos, exhibición de todos los servicios con fotos reales y editor previo al renderizado.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setShowEditor((prev) => !prev)}
            className={`inline-flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md border px-3 text-xs font-bold transition-colors ${
              showEditor
                ? 'border-sky-600 bg-sky-50 text-sky-900'
                : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
            }`}
          >
            <Edit3 className="h-3.5 w-3.5" />
            {showEditor ? 'Ocultar Editor Previo' : 'Editar Escenas y Estilo'}
          </button>

          <button
            type="button"
            disabled={isRecording || activeScenes.length === 0}
            onClick={() => void handleRecordAndDownloadWebm()}
            className="inline-flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md bg-rose-700 px-3.5 text-xs font-bold text-white hover:bg-rose-800 disabled:opacity-50"
          >
            {isRecording ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Download className="h-3.5 w-3.5" />
            )}
            {isRecording
              ? `Grabando ${currentTime.toFixed(1)}s / 20s...`
              : 'Grabar y Descargar Video (.webm)'}
          </button>
        </div>
      </div>

      {exportMessage && (
        <div className="flex items-center gap-2 rounded-lg border border-sky-200 bg-sky-50 px-3.5 py-2 text-xs font-semibold text-sky-900">
          <CheckCircle2 className="h-4 w-4 shrink-0 text-sky-700" />
          <span>{exportMessage}</span>
        </div>
      )}

      {/* Pre-Playback / Pre-Export Editor */}
      {showEditor && (
        <div className="space-y-4 rounded-xl border border-slate-200 bg-slate-50 p-4">
          <div className="grid grid-cols-1 gap-3 lg:grid-cols-3">
            <div>
              <label className="mb-1 block text-[11px] font-bold uppercase text-slate-700">
                Título Empresa (Portada y Cierre 3D)
              </label>
              <input
                type="text"
                value={heroHeadline}
                onChange={(e) => setHeroHeadline(e.target.value)}
                className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-bold text-slate-900"
              />
            </div>

            <div>
              <label className="mb-1 block text-[11px] font-bold uppercase text-slate-700">
                Subtítulo Tecnológico Intro
              </label>
              <input
                type="text"
                value={heroTagline}
                onChange={(e) => setHeroTagline(e.target.value)}
                className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-800"
              />
            </div>

            <div>
              <label className="mb-1 block text-[11px] font-bold uppercase text-slate-700">
                Llamado a la Acción / Contacto Final
              </label>
              <input
                type="text"
                value={closingCta}
                onChange={(e) => setClosingCta(e.target.value)}
                className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-800"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 border-t border-slate-200 pt-3 lg:grid-cols-3">
            {/* Theme Picker */}
            <div>
              <span className="mb-1.5 flex items-center gap-1.5 text-[11px] font-bold uppercase text-slate-700">
                <Sparkles className="h-3.5 w-3.5 text-sky-700" />
                Escenario Holográfico 3D
              </span>
              <div className="grid grid-cols-2 gap-1.5">
                {TECH_THEMES.map((th) => (
                  <button
                    key={th.id}
                    type="button"
                    onClick={() => setThemeId(th.id)}
                    className={`rounded-md border px-2.5 py-1.5 text-left text-[11px] font-bold transition-colors ${
                      themeId === th.id
                        ? 'border-sky-600 bg-sky-100 text-sky-950'
                        : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    {th.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Logo 3D Motion Speed */}
            <div>
              <span className="mb-1.5 block text-[11px] font-bold uppercase text-slate-700">
                Dinámica Orbital Logo 3D
              </span>
              <div className="grid grid-cols-3 gap-1.5">
                {(['elegante', 'dinamica', 'turbo'] as const).map((sp) => (
                  <button
                    key={sp}
                    type="button"
                    onClick={() => setRotationSpeed(sp)}
                    className={`rounded-md border px-2 py-1.5 text-[11px] font-bold capitalize ${
                      rotationSpeed === sp
                        ? 'border-slate-900 bg-slate-900 text-white'
                        : 'border-slate-300 bg-white text-slate-700'
                    }`}
                  >
                    {sp}
                  </button>
                ))}
              </div>
            </div>

            {/* Soundtrack Control */}
            <div>
              <span className="mb-1.5 flex items-center gap-1.5 text-[11px] font-bold uppercase text-slate-700">
                <Music className="h-3.5 w-3.5 text-amber-600" />
                Música: The Final Countdown (20s)
              </span>
              <div className="flex items-center gap-3 rounded-md border border-slate-300 bg-white px-3 py-1.5">
                <label className="flex items-center gap-1.5 text-xs font-bold text-slate-800">
                  <input
                    type="checkbox"
                    checked={musicEnabled}
                    onChange={(e) => setMusicEnabled(e.target.checked)}
                  />
                  Activa
                </label>
                <input
                  type="range"
                  aria-label="Volumen musicalización"
                  min={0.1}
                  max={1}
                  step={0.05}
                  value={musicVolume}
                  onChange={(e) => setMusicVolume(Number(e.target.value))}
                  className="flex-1"
                />
                <span className="font-mono text-[11px] font-bold text-slate-700">
                  {Math.round(musicVolume * 100)}%
                </span>
              </div>
            </div>
          </div>

          {/* Editable 6 Activity Scenes */}
          <div className="border-t border-slate-200 pt-3">
            <div className="mb-2 text-[11px] font-bold uppercase text-slate-700">
              Escenas de Servicios y Fotos Reales Incluidas ({activeScenes.length} / {scenes.length} activas)
            </div>
            <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2 lg:grid-cols-3">
              {scenes.map((sc, idx) => (
                <div
                  key={sc.id}
                  className={`flex items-start gap-2.5 rounded-lg border p-2.5 ${
                    sc.enabled
                      ? 'border-slate-300 bg-white'
                      : 'border-slate-200 bg-slate-100 opacity-60'
                  }`}
                >
                  <img
                    src={sc.imageUrl}
                    alt={sc.title}
                    className="h-14 w-20 shrink-0 rounded object-cover"
                  />
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex items-center justify-between gap-1">
                      <span className="font-mono text-[10px] font-extrabold text-sky-800">
                        {sc.orderNumber}
                      </span>
                      <label className="flex items-center gap-1 text-[10px] font-bold text-slate-700">
                        <input
                          type="checkbox"
                          checked={sc.enabled}
                          onChange={(e) => {
                            const checked = e.target.checked;
                            setScenes((prev) =>
                              prev.map((x, i) => (i === idx ? { ...x, enabled: checked } : x))
                            );
                          }}
                        />
                        Incluir
                      </label>
                    </div>
                    <input
                      type="text"
                      value={sc.title}
                      onChange={(e) =>
                        setScenes((prev) =>
                          prev.map((x, i) => (i === idx ? { ...x, title: e.target.value } : x))
                        )
                      }
                      className="w-full rounded border border-slate-200 px-1.5 py-0.5 text-[11px] font-bold text-slate-900"
                    />
                    <input
                      type="text"
                      value={sc.subtitle}
                      onChange={(e) =>
                        setScenes((prev) =>
                          prev.map((x, i) => (i === idx ? { ...x, subtitle: e.target.value } : x))
                        )
                      }
                      className="w-full rounded border border-slate-200 px-1.5 py-0.5 text-[10px] text-slate-600"
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* 16:9 3D Viewport + Synchronized HUD Overlay + Bottom Playback Dock */}
      <div className="overflow-hidden rounded-xl border border-slate-800 bg-slate-950">
        <div className="relative aspect-video w-full">
          <div ref={mountRef} className="h-full w-full" />
          <canvas
            ref={hudCanvasRef}
            width={1280}
            height={720}
            className="pointer-events-none absolute inset-0 h-full w-full"
          />
        </div>

        {/* Unified Bottom Playback Control Dock (never overlays WebGL with blur) */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-800 bg-slate-900 px-4 py-3 text-white">
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={isRecording}
              onClick={handleTogglePlay}
              className="inline-flex h-9 items-center gap-1.5 rounded-md bg-sky-600 px-4 text-xs font-bold text-white hover:bg-sky-500 disabled:opacity-50"
            >
              {isPlaying ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
              {isPlaying ? 'Pausar' : currentTime >= TOTAL_DURATION_SEC - 0.1 ? 'Reproducir de Nuevo' : 'Reproducir 20s'}
            </button>

            <button
              type="button"
              disabled={isRecording}
              onClick={handleRestart}
              className="inline-flex h-9 items-center gap-1.5 rounded-md border border-slate-700 bg-slate-800 px-3 text-xs font-semibold text-slate-200 hover:bg-slate-700 disabled:opacity-50"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Reiniciar
            </button>

            <button
              type="button"
              onClick={() => setMuted((m) => !m)}
              title={muted ? 'Activar audio' : 'Silenciar audio'}
              className="inline-flex h-9 w-9 items-center justify-center rounded-md border border-slate-700 bg-slate-800 text-slate-200 hover:bg-slate-700"
            >
              {muted || !musicEnabled ? (
                <VolumeX className="h-4 w-4 text-rose-400" />
              ) : (
                <Volume2 className="h-4 w-4 text-emerald-400" />
              )}
            </button>
          </div>

          <div className="flex min-w-[240px] flex-1 items-center gap-3">
            <span className="font-mono text-xs font-bold text-sky-400 tabular-nums">
              {currentTime.toFixed(1)}s
            </span>
            <input
              type="range"
              aria-label="Línea de tiempo video 20 segundos"
              min={0}
              max={TOTAL_DURATION_SEC}
              step={0.1}
              value={currentTime}
              onChange={(e) => handleScrub(Number(e.target.value))}
              className="flex-1"
            />
            <span className="font-mono text-xs font-semibold text-slate-400 tabular-nums">
              20.0s
            </span>
          </div>
        </div>
      </div>
    </section>
  );
}
