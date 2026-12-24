import React, {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
} from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  Camera,
  ChevronDown,
  ChevronUp,
  Droplets,
  Eye,
  Maximize2,
  Minimize2,
  RotateCcw,
  X,
} from 'lucide-react';
import {
  CAMERA_PRESETS,
  CATEGORY_LABELS,
  FIRE_PIPING_COMPONENTS,
  FirePipingComponentSpec,
  SEVERITY_META,
} from '../data/firePipingT2301Data';
import { createFirePipingTextures } from '../utils/firePipingTextures';
import { withBaseUrl } from '../data/activitiesData';

export interface FirePiping3DViewerHandle {
  captureSnapshotDataUrl: () => string | null;
}

interface FirePiping3DViewerProps {
  selectedComponentId?: string | null;
  onSelectComponent?: (component: FirePipingComponentSpec | null) => void;
  className?: string;
}

// Pre-allocated math helpers outside render loop (zero GC in animation frames)
const _tmpVec = new THREE.Vector3();
const _tmpVec2 = new THREE.Vector3();
const _upVec = new THREE.Vector3(0, 1, 0);
const _zVec = new THREE.Vector3(0, 0, 1);

function seededRand(seed: number) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function detectSoftwareGl(): boolean {
  try {
    const probeCanvas = document.createElement('canvas');
    const gl =
      probeCanvas.getContext('webgl2') || probeCanvas.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

export const FirePiping3DViewer = forwardRef<
  FirePiping3DViewerHandle,
  FirePiping3DViewerProps
>(({ selectedComponentId, onSelectComponent, className = '' }, ref) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mountRef = useRef<HTMLDivElement | null>(null);
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
  const sceneRef = useRef<THREE.Scene | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const controlsRef = useRef<OrbitControls | null>(null);

  const [webglError, setWebglError] = useState<string | null>(null);
  const [activePreset, setActivePreset] = useState<string>('general');
  const [showFlow, setShowFlow] = useState<boolean>(false);
  const [xrayMode, setXrayMode] = useState<boolean>(false);
  const [dockCollapsed, setDockCollapsed] = useState<boolean>(false);
  const [showHeaderBadge, setShowHeaderBadge] = useState<boolean>(true);
  const [isFullscreen, setIsFullscreen] = useState<boolean>(false);
  const [selectedSpec, setSelectedSpec] =
    useState<FirePipingComponentSpec | null>(null);

  // Mutable refs so React state toggles never tear down WebGL
  const showFlowRef = useRef(showFlow);
  const xrayModeRef = useRef(xrayMode);
  const selectedIdRef = useRef<string | null>(selectedComponentId ?? null);
  const onSelectRef = useRef(onSelectComponent);
  const triggerRenderRef = useRef<(() => void) | null>(null);
  const flyToPresetRef = useRef<((presetId: string) => void) | null>(null);
  const updateXrayRef = useRef<((enabled: boolean) => void) | null>(null);
  const updateFlowVisRef = useRef<((enabled: boolean) => void) | null>(null);
  const updateHighlightRef = useRef<((id: string | null) => void) | null>(null);

  useEffect(() => {
    onSelectRef.current = onSelectComponent;
  }, [onSelectComponent]);

  useEffect(() => {
    showFlowRef.current = showFlow;
    updateFlowVisRef.current?.(showFlow);
    triggerRenderRef.current?.();
  }, [showFlow]);

  useEffect(() => {
    xrayModeRef.current = xrayMode;
    updateXrayRef.current?.(xrayMode);
    triggerRenderRef.current?.();
  }, [xrayMode]);

  useEffect(() => {
    if (selectedComponentId !== undefined) {
      selectedIdRef.current = selectedComponentId;
      const found =
        FIRE_PIPING_COMPONENTS.find((c) => c.id === selectedComponentId) ?? null;
      setSelectedSpec(found);
      updateHighlightRef.current?.(selectedComponentId);
      triggerRenderRef.current?.();
    }
  }, [selectedComponentId]);

  useImperativeHandle(ref, () => ({
    captureSnapshotDataUrl: () => {
      const r = rendererRef.current;
      const s = sceneRef.current;
      const c = cameraRef.current;
      if (!r || !s || !c) return null;
      try {
        r.render(s, c);
        return r.domElement.toDataURL('image/png');
      } catch {
        return null;
      }
    },
  }));

  useEffect(() => {
    const onFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setSelectedSpec(null);
        selectedIdRef.current = null;
        onSelectRef.current?.(null);
        updateHighlightRef.current?.(null);
        triggerRenderRef.current?.();
      }
    };
    document.addEventListener('fullscreenchange', onFsChange);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('fullscreenchange', onFsChange);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, []);

  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return;

    const isSoftwareGl = detectSoftwareGl();

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        powerPreference: 'high-performance',
        preserveDrawingBuffer: false,
      });
    } catch {
      setWebglError(
        'No se pudo inicializar el motor WebGL 3D en este dispositivo. Puede consultar los planos 2D técnicos y fotos de campo.'
      );
      return;
    }

    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 0.98;
    renderer.setPixelRatio(
      isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2)
    );
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.setSize(mount.clientWidth || 640, mount.clientHeight || 480);
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.touchAction = 'none';
    mount.appendChild(renderer.domElement);
    rendererRef.current = renderer;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#b0cae2');
    scene.fog = new THREE.Fog('#d0dee9', 46, 140);
    sceneRef.current = scene;

    // Studio environment map scaled gently for natural outdoor matte paint & steel
    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const envTex = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTex;
    scene.environmentIntensity = 0.55;
    pmremGenerator.dispose();

    const width = mount.clientWidth || 640;
    const height = mount.clientHeight || 480;
    const camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 220);
    camera.position.set(1.2, 3.2, 10.2);
    cameraRef.current = camera;

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.set(0.6, 1.3, -1.0);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.07;
    controls.enablePan = true;
    controls.enableZoom = true;
    controls.enableRotate = true;
    controls.minDistance = 0.9;
    controls.maxDistance = 48;
    controls.maxPolarAngle = Math.PI * 0.495;
    controls.touches = {
      ONE: THREE.TOUCH.ROTATE,
      TWO: THREE.TOUCH.DOLLY_PAN,
    };
    controls.update();
    controlsRef.current = controls;

    // === 3-Point Tropical Outdoor Sunlight Rig ===
    const hemiLight = new THREE.HemisphereLight('#d6e8ff', '#877860', 0.78);
    scene.add(hemiLight);

    const sunLight = new THREE.DirectionalLight('#fff0cf', 2.2);
    sunLight.position.set(20, 22, 16);
    if (!isSoftwareGl) {
      sunLight.castShadow = true;
      sunLight.shadow.mapSize.set(2048, 2048);
      sunLight.shadow.camera.near = 2;
      sunLight.shadow.camera.far = 85;
      sunLight.shadow.camera.left = -26;
      sunLight.shadow.camera.right = 24;
      sunLight.shadow.camera.top = 20;
      sunLight.shadow.camera.bottom = -24;
      sunLight.shadow.bias = -0.0004;
      sunLight.shadow.normalBias = 0.025;
    }
    scene.add(sunLight);

    const rimLight = new THREE.DirectionalLight('#c2dcf6', 0.45);
    rimLight.position.set(-18, 10, -16);
    scene.add(rimLight);

    // === Procedural PBR Texture Pack ===
    const maxAniso = renderer.capabilities.getMaxAnisotropy();
    const tex = createFirePipingTextures(maxAniso);

    // === Materials ===
    const allMaterials: THREE.Material[] = [];
    const trackMat = <T extends THREE.Material>(m: T): T => {
      allMaterials.push(m);
      return m;
    };

    const skyMat = trackMat(
      new THREE.MeshBasicMaterial({
        map: tex.skyDomeColor,
        side: THREE.BackSide,
        fog: false,
      })
    );

    const pipeRustMat = trackMat(
      new THREE.MeshStandardMaterial({
        map: tex.pipeRustColor,
        bumpMap: tex.pipeRustBump,
        bumpScale: 0.036,
        roughnessMap: tex.pipeRustRough,
        roughness: 0.94,
        metalness: 0.16,
      })
    );

    const pipeRustDarkMat = trackMat(
      new THREE.MeshStandardMaterial({
        map: tex.pipeRustColor,
        bumpMap: tex.pipeRustBump,
        bumpScale: 0.038,
        roughness: 0.96,
        metalness: 0.2,
        color: new THREE.Color('#8a5e4e'),
      })
    );

    const flangeMat = trackMat(
      new THREE.MeshStandardMaterial({
        map: tex.pipeRustColor,
        bumpMap: tex.pipeRustBump,
        bumpScale: 0.032,
        roughness: 0.9,
        metalness: 0.24,
        color: new THREE.Color('#b88d7c'),
      })
    );

    const gasketMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: '#201f1d',
        roughness: 0.96,
        metalness: 0.04,
      })
    );

    const valveCreamMat = trackMat(
      new THREE.MeshStandardMaterial({
        map: tex.valveCreamColor,
        bumpMap: tex.valveCreamBump,
        bumpScale: 0.02,
        roughness: 0.78,
        metalness: 0.08,
      })
    );

    const handwheelMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: '#191b1e',
        roughness: 0.38,
        metalness: 0.68,
      })
    );

    const boltSteelMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: '#6b4732',
        roughness: 0.72,
        metalness: 0.72,
      })
    );

    const threadedStemMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: '#6f6556',
        roughness: 0.36,
        metalness: 0.86,
      })
    );

    const galvMat = trackMat(
      new THREE.MeshStandardMaterial({
        map: tex.galvSteelColor,
        roughness: 0.34,
        metalness: 0.82,
      })
    );

    const bronzeValveMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: '#7c6a4f',
        roughness: 0.52,
        metalness: 0.68,
      })
    );

    const yellowTapeMat = trackMat(
      new THREE.MeshStandardMaterial({
        map: tex.yellowTapeColor,
        roughness: 0.48,
        metalness: 0.04,
        side: THREE.DoubleSide,
      })
    );

    const concreteMat = trackMat(
      new THREE.MeshStandardMaterial({
        map: tex.concreteColor,
        bumpMap: tex.concreteBump,
        bumpScale: 0.042,
        roughnessMap: tex.concreteRough,
        roughness: 0.96,
        metalness: 0.02,
      })
    );

    const dikeFloorMat = trackMat(
      new THREE.MeshStandardMaterial({
        map: tex.dikeFloorColor,
        bumpMap: tex.dikeFloorBump,
        bumpScale: 0.024,
        roughness: 0.97,
        metalness: 0.0,
      })
    );

    const grassMat = trackMat(
      new THREE.MeshStandardMaterial({
        map: tex.grassBermsColor,
        roughness: 0.95,
        metalness: 0.0,
      })
    );

    const asphaltMat = trackMat(
      new THREE.MeshStandardMaterial({
        map: tex.asphaltColor,
        bumpMap: tex.asphaltBump,
        bumpScale: 0.016,
        roughness: 0.94,
        metalness: 0.02,
      })
    );

    const tankShellMat = trackMat(
      new THREE.MeshStandardMaterial({
        map: tex.tankShellColor,
        bumpMap: tex.tankShellBump,
        bumpScale: 0.032,
        roughnessMap: tex.tankShellRough,
        roughness: 0.88,
        metalness: 0.18,
      })
    );

    const sphereMat = trackMat(
      new THREE.MeshStandardMaterial({
        map: tex.sphereShellColor,
        roughness: 0.66,
        metalness: 0.22,
      })
    );

    const anacoPlateMat = trackMat(
      new THREE.MeshStandardMaterial({
        map: tex.anacoPlateColor,
        roughness: 0.72,
        metalness: 0.42,
      })
    );

    const madeInVzlaMat = trackMat(
      new THREE.MeshStandardMaterial({
        map: tex.madeInVzlaColor,
        roughness: 0.62,
        metalness: 0.14,
      })
    );

    const v86StencilMat = trackMat(
      new THREE.MeshStandardMaterial({
        map: tex.v86StencilColor,
        roughness: 0.88,
        metalness: 0.24,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
      })
    );

    const tagPlateMat = trackMat(
      new THREE.MeshStandardMaterial({
        map: tex.tagPlateColor,
        roughness: 0.84,
        metalness: 0.48,
        side: THREE.DoubleSide,
      })
    );

    const gaugeDialMat = trackMat(
      new THREE.MeshStandardMaterial({
        map: tex.gaugeDialColor,
        roughness: 0.3,
        metalness: 0.05,
      })
    );

    const gaugeGlassMat = trackMat(
      new THREE.MeshPhysicalMaterial({
        color: '#e8f4fc',
        roughness: 0.06,
        metalness: 0.0,
        clearcoat: 1.0,
        clearcoatRoughness: 0.05,
        transparent: true,
        opacity: 0.24,
        depthWrite: false,
      })
    );

    const gaugeBezelMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: '#5a6068',
        roughness: 0.28,
        metalness: 0.88,
      })
    );

    const rebarMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: '#5d3927',
        roughness: 0.88,
        metalness: 0.56,
      })
    );

    const yellowSafetyMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: '#d9a416',
        roughness: 0.54,
        metalness: 0.28,
      })
    );

    const darkPlasticMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: '#1e2022',
        roughness: 0.62,
        metalness: 0.05,
      })
    );

    const blueDrumMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: '#1d4f91',
        roughness: 0.55,
        metalness: 0.15,
      })
    );

    const rockMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: '#b8b19e',
        roughness: 0.94,
        metalness: 0.0,
      })
    );

    const contactShadowMat = trackMat(
      new THREE.MeshBasicMaterial({
        color: '#000000',
        alphaMap: tex.contactShadowAlpha,
        transparent: true,
        opacity: 0.42,
        depthWrite: false,
      })
    );

    const flowMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: '#0ea5e9',
        emissive: '#0284c7',
        emissiveIntensity: 0.85,
        roughness: 0.2,
        metalness: 0.1,
      })
    );

    const railMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: '#2c4f78',
        roughness: 0.54,
        metalness: 0.65,
      })
    );

    const stairMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: '#9c927d',
        roughness: 0.72,
        metalness: 0.52,
      })
    );

    const allGeometries: THREE.BufferGeometry[] = [];
    const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
      allGeometries.push(g);
      return g;
    };

    // Component group registry for tap selection & highlight
    const componentGroups = new Map<string, THREE.Group>();
    const clickableMeshes: THREE.Object3D[] = [];
    const xrayTargets: THREE.Material[] = [tankShellMat, concreteMat];

    function registerComponent(id: string, group: THREE.Group) {
      group.userData.componentId = id;
      group.traverse((child) => {
        if ((child as THREE.Mesh).isMesh) {
          const m = child as THREE.Mesh;
          m.castShadow = !isSoftwareGl;
          m.receiveShadow = true;
          m.userData.componentId = id;
          m.layers.enable(1);
          clickableMeshes.push(m);
        }
      });
      componentGroups.set(id, group);
      scene.add(group);
    }

    // Selection highlight ring (subtle, only visible when user taps a 3D part)
    const highlightRingMat = trackMat(
      new THREE.MeshBasicMaterial({
        color: '#0284c7',
        transparent: true,
        opacity: 0.85,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    const highlightRing = new THREE.Mesh(
      trackGeo(new THREE.RingGeometry(0.42, 0.49, 48)),
      highlightRingMat
    );
    highlightRing.visible = false;
    scene.add(highlightRing);

    // === Reusable High-Detail Mechanical Sub-Assembly Builders ===
    const studGeo = trackGeo(new THREE.CylinderGeometry(0.011, 0.011, 0.115, 8));
    const nutGeo = trackGeo(new THREE.CylinderGeometry(0.022, 0.022, 0.022, 6));

    /** Single weld-neck raised-face flange with bolt studs & hex nuts */
    function addFlange(
      parent: THREE.Group,
      radius: number,
      thickness: number,
      boltsCount: number,
      pos: [number, number, number],
      rot: [number, number, number],
      mat: THREE.Material = flangeMat,
      withHub = true
    ) {
      const fg = new THREE.Group();
      fg.position.set(pos[0], pos[1], pos[2]);
      fg.rotation.set(rot[0], rot[1], rot[2]);

      const disc = new THREE.Mesh(
        trackGeo(new THREE.CylinderGeometry(radius, radius, thickness, 28)),
        mat
      );
      fg.add(disc);

      if (withHub) {
        const hub = new THREE.Mesh(
          trackGeo(
            new THREE.CylinderGeometry(radius * 0.68, radius * 0.78, thickness * 0.85, 24)
          ),
          mat
        );
        hub.position.y = thickness * 0.72;
        fg.add(hub);
      }

      const boltR = radius * 0.8;
      const nutScale = Math.max(0.72, radius / 0.23);
      for (let i = 0; i < boltsCount; i++) {
        const ang = (i / boltsCount) * Math.PI * 2;
        const bx = Math.cos(ang) * boltR;
        const bz = Math.sin(ang) * boltR;
        const nut = new THREE.Mesh(nutGeo, boltSteelMat);
        nut.scale.set(nutScale, 1, nutScale);
        nut.position.set(bx, thickness * 0.55, bz);
        fg.add(nut);
      }
      parent.add(fg);
      return fg;
    }

    /** Paired bolted flange union with visible dark spiral-wound gasket seam & protruding threaded studs */
    function addPairedFlange(
      parent: THREE.Group,
      radius: number,
      thickness: number,
      boltsCount: number,
      pos: [number, number, number],
      rot: [number, number, number],
      mat: THREE.Material = flangeMat
    ) {
      const fg = new THREE.Group();
      fg.position.set(pos[0], pos[1], pos[2]);
      fg.rotation.set(rot[0], rot[1], rot[2]);

      const gap = 0.012;
      const discGeo = trackGeo(new THREE.CylinderGeometry(radius, radius, thickness, 28));
      const d1 = new THREE.Mesh(discGeo, mat);
      d1.position.y = -(thickness * 0.5 + gap * 0.5);
      fg.add(d1);

      const d2 = new THREE.Mesh(discGeo, mat);
      d2.position.y = thickness * 0.5 + gap * 0.5;
      fg.add(d2);

      // Dark gasket seam ring
      const gasket = new THREE.Mesh(
        trackGeo(new THREE.CylinderGeometry(radius * 0.94, radius * 0.94, gap + 0.002, 24)),
        gasketMat
      );
      fg.add(gasket);

      // Weld-neck tapers on both faces
      const hubGeo = trackGeo(
        new THREE.CylinderGeometry(radius * 0.62, radius * 0.74, thickness * 0.7, 24)
      );
      const h1 = new THREE.Mesh(hubGeo, mat);
      h1.rotation.x = Math.PI;
      h1.position.y = -(thickness + gap * 0.5 + thickness * 0.25);
      fg.add(h1);

      const h2 = new THREE.Mesh(hubGeo, mat);
      h2.position.y = thickness + gap * 0.5 + thickness * 0.25;
      fg.add(h2);

      // Through-studs + dual hex nuts
      const boltR = radius * 0.8;
      const s = Math.max(0.75, radius / 0.23);
      for (let i = 0; i < boltsCount; i++) {
        const ang = (i / boltsCount) * Math.PI * 2;
        const bx = Math.cos(ang) * boltR;
        const bz = Math.sin(ang) * boltR;

        const stud = new THREE.Mesh(studGeo, boltSteelMat);
        stud.scale.set(s, (thickness * 2 + 0.055) / 0.115, s);
        stud.position.set(bx, 0, bz);
        fg.add(stud);

        const nTop = new THREE.Mesh(nutGeo, boltSteelMat);
        nTop.scale.set(s, 1, s);
        nTop.position.set(bx, thickness + gap * 0.5 + 0.011, bz);
        fg.add(nTop);

        const nBot = new THREE.Mesh(nutGeo, boltSteelMat);
        nBot.scale.set(s, 1, s);
        nBot.position.set(bx, -(thickness + gap * 0.5 + 0.011), bz);
        fg.add(nBot);
      }

      parent.add(fg);
      return fg;
    }

    /** Subtle raised circumferential weld bead ring */
    function addWeldBead(
      parent: THREE.Group,
      radius: number,
      pos: [number, number, number],
      rot: [number, number, number]
    ) {
      const bead = new THREE.Mesh(
        trackGeo(new THREE.TorusGeometry(radius, 0.011, 8, 28)),
        pipeRustDarkMat
      );
      bead.position.set(pos[0], pos[1], pos[2]);
      bead.rotation.set(rot[0], rot[1], rot[2]);
      parent.add(bead);
    }

    function buildHandwheel(
      radius: number,
      tubeRadius: number,
      spokes = 6
    ): THREE.Group {
      const wg = new THREE.Group();
      const rim = new THREE.Mesh(
        trackGeo(new THREE.TorusGeometry(radius, tubeRadius, 12, 36)),
        handwheelMat
      );
      wg.add(rim);

      const hub = new THREE.Mesh(
        trackGeo(
          new THREE.CylinderGeometry(radius * 0.21, radius * 0.24, tubeRadius * 2.6, 18)
        ),
        handwheelMat
      );
      hub.rotation.x = Math.PI / 2;
      wg.add(hub);

      const nut = new THREE.Mesh(
        trackGeo(new THREE.CylinderGeometry(radius * 0.11, radius * 0.11, tubeRadius * 3.6, 6)),
        boltSteelMat
      );
      nut.rotation.x = Math.PI / 2;
      wg.add(nut);

      const spokeGeo = trackGeo(
        new THREE.CylinderGeometry(tubeRadius * 0.6, tubeRadius * 0.72, radius * 0.94, 8)
      );
      for (let i = 0; i < spokes; i++) {
        const ang = (i / spokes) * Math.PI * 2;
        const s = new THREE.Mesh(spokeGeo, handwheelMat);
        s.position.set(
          Math.cos(ang) * radius * 0.48,
          Math.sin(ang) * radius * 0.48,
          0
        );
        s.rotation.z = ang - Math.PI / 2;
        wg.add(s);
      }
      return wg;
    }

    /**
     * Realistic flanged OS&Y Gate Valve (weathered cream painted cast body + black spoked handwheel)
     */
    function buildGateValve(
      scale: number,
      bodyMat: THREE.Material = valveCreamMat,
      withMadeInVzla = false
    ): THREE.Group {
      const g = new THREE.Group();
      const rPipe = 0.112 * scale;
      const rFlange = 0.225 * scale;
      const faceToFace = 0.48 * scale;

      // Cast central body cavity with reinforcing ribs
      const body = new THREE.Mesh(
        trackGeo(new THREE.SphereGeometry(rPipe * 1.48, 24, 18)),
        bodyMat
      );
      body.scale.set(1.18, 1.1, 1.08);
      g.add(body);

      const neck = new THREE.Mesh(
        trackGeo(new THREE.CylinderGeometry(rPipe, rPipe, faceToFace, 24)),
        bodyMat
      );
      neck.rotation.z = Math.PI / 2;
      g.add(neck);

      // Raised horizontal rib on side of body
      const rib = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(0.28 * scale, 0.032 * scale, 0.34 * scale)),
        bodyMat
      );
      g.add(rib);

      // Optional embossed "HECHO EN VENEZUELA" plate (Valve V-01)
      if (withMadeInVzla) {
        const vzla = new THREE.Mesh(
          trackGeo(new THREE.PlaneGeometry(0.24 * scale, 0.075 * scale)),
          madeInVzlaMat
        );
        vzla.position.set(0, -0.02 * scale, rPipe * 1.6);
        g.add(vzla);
        // Also oriented toward -X side when rotated vertical for photo angle 1
        const vzlaSide = new THREE.Mesh(
          trackGeo(new THREE.PlaneGeometry(0.22 * scale, 0.072 * scale)),
          madeInVzlaMat
        );
        vzlaSide.position.set(0, -rPipe * 1.56, 0.02 * scale);
        vzlaSide.rotation.x = Math.PI / 2;
        vzlaSide.rotation.z = -Math.PI / 2;
        g.add(vzlaSide);
      }

      // End flanges with protruding bolts
      addFlange(
        g,
        rFlange,
        0.042 * scale,
        8,
        [-faceToFace / 2, 0, 0],
        [0, 0, Math.PI / 2],
        bodyMat,
        false
      );
      addFlange(
        g,
        rFlange,
        0.042 * scale,
        8,
        [faceToFace / 2, 0, 0],
        [0, 0, Math.PI / 2],
        bodyMat,
        false
      );

      // Bolted oval bonnet flange + OS&Y yoke pointing toward +Z
      const yoke = new THREE.Group();
      const bonnetFlange = new THREE.Mesh(
        trackGeo(new THREE.CylinderGeometry(0.145 * scale, 0.145 * scale, 0.056 * scale, 20)),
        bodyMat
      );
      bonnetFlange.scale.set(0.84, 1, 1.24);
      bonnetFlange.rotation.x = Math.PI / 2;
      bonnetFlange.position.set(0, 0, 0.14 * scale);
      yoke.add(bonnetFlange);

      // Bonnet bolts (8) around oval rim
      for (let i = 0; i < 8; i++) {
        const ang = (i / 8) * Math.PI * 2;
        const b = new THREE.Mesh(nutGeo, boltSteelMat);
        b.scale.setScalar(0.76 * scale);
        b.rotation.x = Math.PI / 2;
        b.position.set(
          Math.cos(ang) * 0.1 * scale,
          Math.sin(ang) * 0.15 * scale,
          0.175 * scale
        );
        yoke.add(b);
      }

      const bonnetDome = new THREE.Mesh(
        trackGeo(new THREE.CylinderGeometry(0.08 * scale, 0.128 * scale, 0.16 * scale, 18)),
        bodyMat
      );
      bonnetDome.rotation.x = Math.PI / 2;
      bonnetDome.position.set(0, 0, 0.24 * scale);
      yoke.add(bonnetDome);

      // Packing gland follower flange + 2 gland studs/nuts
      const gland = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(0.155 * scale, 0.068 * scale, 0.032 * scale)),
        bodyMat
      );
      gland.position.set(0, 0, 0.33 * scale);
      yoke.add(gland);

      [-0.056 * scale, 0.056 * scale].forEach((gx) => {
        const gStud = new THREE.Mesh(
          trackGeo(new THREE.CylinderGeometry(0.008 * scale, 0.008 * scale, 0.095 * scale, 8)),
          boltSteelMat
        );
        gStud.rotation.x = Math.PI / 2;
        gStud.position.set(gx, 0, 0.32 * scale);
        yoke.add(gStud);
        const gNut = new THREE.Mesh(nutGeo, boltSteelMat);
        gNut.scale.setScalar(0.55 * scale);
        gNut.rotation.x = Math.PI / 2;
        gNut.position.set(gx, 0, 0.355 * scale);
        yoke.add(gNut);
      });

      // Dark gasket seam under oval bonnet flange
      const bonnetGasket = new THREE.Mesh(
        trackGeo(new THREE.CylinderGeometry(0.141 * scale, 0.141 * scale, 0.012 * scale, 18)),
        gasketMat
      );
      bonnetGasket.scale.set(0.84, 1, 1.24);
      bonnetGasket.rotation.x = Math.PI / 2;
      bonnetGasket.position.set(0, 0, 0.11 * scale);
      yoke.add(bonnetGasket);

      // Twin sculpted yoke arms
      const armGeo = trackGeo(
        new THREE.BoxGeometry(0.038 * scale, 0.044 * scale, 0.34 * scale)
      );
      const armTop = new THREE.Mesh(armGeo, bodyMat);
      armTop.position.set(0, 0.072 * scale, 0.45 * scale);
      armTop.rotation.x = 0.1;
      yoke.add(armTop);

      const armBot = new THREE.Mesh(armGeo, bodyMat);
      armBot.position.set(0, -0.072 * scale, 0.45 * scale);
      armBot.rotation.x = -0.1;
      yoke.add(armBot);

      const yokeCollar = new THREE.Mesh(
        trackGeo(new THREE.CylinderGeometry(0.068 * scale, 0.08 * scale, 0.095 * scale, 18)),
        bodyMat
      );
      yokeCollar.rotation.x = Math.PI / 2;
      yokeCollar.position.set(0, 0, 0.61 * scale);
      yoke.add(yokeCollar);

      // Brass/steel yoke sleeve bushing nut
      const bushingNut = new THREE.Mesh(
        trackGeo(new THREE.CylinderGeometry(0.042 * scale, 0.046 * scale, 0.036 * scale, 6)),
        bronzeValveMat
      );
      bushingNut.rotation.x = Math.PI / 2;
      bushingNut.position.set(0, 0, 0.66 * scale);
      yoke.add(bushingNut);

      // Rising threaded metallic stem
      const stem = new THREE.Mesh(
        trackGeo(new THREE.CylinderGeometry(0.02 * scale, 0.02 * scale, 0.52 * scale, 12)),
        threadedStemMat
      );
      stem.rotation.x = Math.PI / 2;
      stem.position.set(0, 0, 0.48 * scale);
      yoke.add(stem);

      // Handwheel on front (+Z)
      const hw = buildHandwheel(0.32 * scale, 0.024 * scale, 6);
      hw.position.set(0, 0, 0.68 * scale);
      yoke.add(hw);

      g.add(yoke);
      return g;
    }

    /**
     * Realistic Bolted-Bonnet Swing Check Valve ("ANACO")
     */
    function buildAnacoCheckValve(scale: number): THREE.Group {
      const g = new THREE.Group();
      const rPipe = 0.122 * scale;
      const rFlange = 0.235 * scale;
      const len = 0.66 * scale;

      const bodySphere = new THREE.Mesh(
        trackGeo(new THREE.SphereGeometry(0.245 * scale, 28, 20)),
        pipeRustMat
      );
      bodySphere.scale.set(1.2, 0.94, 1.0);
      g.add(bodySphere);

      const necks = new THREE.Mesh(
        trackGeo(new THREE.CylinderGeometry(rPipe, rPipe, len, 24)),
        pipeRustMat
      );
      necks.rotation.z = Math.PI / 2;
      g.add(necks);

      // Subtle belly stiffener band
      const band = new THREE.Mesh(
        trackGeo(new THREE.TorusGeometry(0.244 * scale, 0.012 * scale, 8, 28)),
        pipeRustDarkMat
      );
      band.rotation.x = Math.PI / 2;
      band.scale.set(1.18, 0.98, 1);
      g.add(band);

      // Paired end flanges with 8 bolts each
      addFlange(g, rFlange, 0.044 * scale, 8, [-len / 2, 0, 0], [0, 0, Math.PI / 2]);
      addFlange(g, rFlange, 0.044 * scale, 8, [len / 2, 0, 0], [0, 0, Math.PI / 2]);

      // Heavy bolted top bonnet cover (10 bolts + gasket)
      const neckTop = new THREE.Mesh(
        trackGeo(new THREE.CylinderGeometry(0.185 * scale, 0.205 * scale, 0.19 * scale, 24)),
        pipeRustMat
      );
      neckTop.position.set(0, 0.19 * scale, 0);
      g.add(neckTop);

      // Dark crevice shadow band right below heavy bolted bonnet flange
      const neckBand = new THREE.Mesh(
        trackGeo(new THREE.CylinderGeometry(0.205 * scale, 0.205 * scale, 0.022 * scale, 22)),
        gasketMat
      );
      neckBand.position.set(0, 0.255 * scale, 0);
      g.add(neckBand);

      addPairedFlange(g, 0.248 * scale, 0.036 * scale, 10, [0, 0.295 * scale, 0], [0, 0, 0]);

      const capDome = new THREE.Mesh(
        trackGeo(
          new THREE.CylinderGeometry(0.11 * scale, 0.195 * scale, 0.048 * scale, 22)
        ),
        pipeRustMat
      );
      capDome.position.set(0, 0.355 * scale, 0);
      g.add(capDome);

      // Subtle forged reinforcing cross ribs on top bonnet cap
      const ribGeo = trackGeo(new THREE.BoxGeometry(0.28 * scale, 0.022 * scale, 0.028 * scale));
      const rib1 = new THREE.Mesh(ribGeo, pipeRustDarkMat);
      rib1.position.set(0, 0.365 * scale, 0);
      g.add(rib1);
      const rib2 = rib1.clone();
      rib2.rotation.y = Math.PI / 2;
      g.add(rib2);

      // Top lifting lug boss
      const lug = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(0.08 * scale, 0.045 * scale, 0.035 * scale)),
        pipeRustDarkMat
      );
      lug.position.set(0, 0.39 * scale, 0);
      g.add(lug);

      // Hinge pin hex plugs on both sides
      const pin = new THREE.Mesh(
        trackGeo(new THREE.CylinderGeometry(0.028 * scale, 0.028 * scale, 0.54 * scale, 6)),
        boltSteelMat
      );
      pin.rotation.x = Math.PI / 2;
      pin.position.set(-0.085 * scale, 0.145 * scale, 0);
      g.add(pin);

      // Embossed ANACO plaques front & back
      const plateGeo = trackGeo(new THREE.PlaneGeometry(0.24 * scale, 0.09 * scale));
      const plateFront = new THREE.Mesh(plateGeo, anacoPlateMat);
      plateFront.position.set(0, -0.02 * scale, 0.248 * scale);
      g.add(plateFront);

      const plateBack = new THREE.Mesh(plateGeo, anacoPlateMat);
      plateBack.position.set(0, -0.02 * scale, -0.248 * scale);
      plateBack.rotation.y = Math.PI;
      g.add(plateBack);

      return g;
    }

    /** Small auxiliary / drain gate valve with optional shredded yellow caution tape */
    function buildSmallDrainValve(
      scale: number,
      withYellowTape = false
    ): THREE.Group {
      const g = new THREE.Group();
      const bodyMat = bronzeValveMat;
      const body = new THREE.Mesh(
        trackGeo(new THREE.CylinderGeometry(0.068 * scale, 0.078 * scale, 0.17 * scale, 24)),
        bodyMat
      );
      g.add(body);

      const waistBand = new THREE.Mesh(
        trackGeo(new THREE.TorusGeometry(0.072 * scale, 0.012 * scale, 10, 24)),
        bodyMat
      );
      waistBand.rotation.x = Math.PI / 2;
      waistBand.position.y = 0.045 * scale;
      g.add(waistBand);

      const bonnetNut = new THREE.Mesh(
        trackGeo(new THREE.CylinderGeometry(0.048 * scale, 0.056 * scale, 0.052 * scale, 6)),
        bodyMat
      );
      bonnetNut.position.set(0, 0.105 * scale, 0);
      g.add(bonnetNut);

      const stem = new THREE.Mesh(
        trackGeo(new THREE.CylinderGeometry(0.015 * scale, 0.015 * scale, 0.18 * scale, 12)),
        threadedStemMat
      );
      stem.position.set(0, 0.18 * scale, 0);
      g.add(stem);

      const hw = buildHandwheel(0.115 * scale, 0.014 * scale, 5);
      hw.rotation.x = Math.PI / 2;
      hw.position.set(0, 0.255 * scale, 0);
      g.add(hw);

      // Lateral threaded outlet nozzle (hollow dark bore)
      const outlet = new THREE.Mesh(
        trackGeo(new THREE.CylinderGeometry(0.046 * scale, 0.048 * scale, 0.135 * scale, 20)),
        bodyMat
      );
      outlet.rotation.x = Math.PI / 2;
      outlet.position.set(0, -0.02 * scale, 0.08 * scale);
      g.add(outlet);

      const outletLip = new THREE.Mesh(
        trackGeo(new THREE.TorusGeometry(0.043 * scale, 0.008 * scale, 8, 20)),
        bodyMat
      );
      outletLip.position.set(0, -0.02 * scale, 0.145 * scale);
      g.add(outletLip);

      const bore = new THREE.Mesh(
        trackGeo(new THREE.CircleGeometry(0.032 * scale, 18)),
        gasketMat
      );
      bore.position.set(0, -0.02 * scale, 0.149 * scale);
      g.add(bore);

      // Multi-strip knotted yellow caution tape wrapping around valve V-03 (exact close-up look!)
      if (withYellowTape) {
        for (let i = 0; i < 3; i++) {
          const wrap = new THREE.Mesh(
            trackGeo(new THREE.TorusGeometry((0.08 + i * 0.007) * scale, 0.015 * scale, 8, 22)),
            yellowTapeMat
          );
          wrap.rotation.x = Math.PI / 2 + (i - 1) * 0.26;
          wrap.rotation.y = i * 0.45;
          wrap.position.y = (-0.015 + i * 0.028) * scale;
          g.add(wrap);
        }
        const tailGeo = trackGeo(new THREE.PlaneGeometry(0.048 * scale, 0.19 * scale));
        const t1 = new THREE.Mesh(tailGeo, yellowTapeMat);
        t1.position.set(-0.072 * scale, -0.105 * scale, 0.045 * scale);
        t1.rotation.set(0.22, 0.36, 0.28);
        g.add(t1);
        const t2 = new THREE.Mesh(tailGeo, yellowTapeMat);
        t2.position.set(0.068 * scale, -0.125 * scale, 0.032 * scale);
        t2.rotation.set(-0.18, -0.35, -0.24);
        g.add(t2);
        const t3 = new THREE.Mesh(tailGeo, yellowTapeMat);
        t3.scale.set(0.72, 0.78, 1);
        t3.position.set(-0.015 * scale, -0.135 * scale, 0.055 * scale);
        t3.rotation.set(0.32, 0.12, -0.16);
        g.add(t3);
      }

      return g;
    }

    /** Galvanized C-channel pedestal support + U-bolt with bottom nuts + weathered concrete footing */
    function buildPipeSupport(
      x: number,
      pipeBottomY: number,
      pipeRadius: number,
      withLooseRock = false
    ): THREE.Group {
      const g = new THREE.Group();
      g.position.set(x, 0, 0);

      // Soft ground contact shadow decal under footing
      const cShadow = new THREE.Mesh(
        trackGeo(new THREE.PlaneGeometry(1.15, 1.15)),
        contactShadowMat
      );
      cShadow.rotation.x = -Math.PI / 2;
      cShadow.position.set(0, 0.01, 0);
      g.add(cShadow);

      // Concrete footing pedestal sitting flush on crest with chamfered top collar
      const pedH = 0.38;
      const ped = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(0.58, pedH, 0.58)),
        concreteMat
      );
      ped.position.set(0, pedH / 2 - 0.04, 0);
      g.add(ped);

      const pedCap = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(0.54, 0.03, 0.54)),
        concreteMat
      );
      pedCap.position.set(0, pedH - 0.045, 0);
      g.add(pedCap);

      // Steel baseplate + weld stiffener gussets
      const bp = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(0.38, 0.026, 0.38)),
        galvMat
      );
      bp.position.set(0, pedH - 0.026, 0);
      g.add(bp);

      const gussetGeo = trackGeo(new THREE.BoxGeometry(0.06, 0.08, 0.016));
      [
        [0.055, 0.064],
        [0.055, -0.064],
      ].forEach(([gx, gz]) => {
        const gus = new THREE.Mesh(gussetGeo, galvMat);
        gus.position.set(gx, pedH + 0.022, gz);
        g.add(gus);
      });

      // 4 anchor bolts + washers + protruding threaded studs
      const anchors: Array<[number, number]> = [
        [-0.14, -0.14],
        [0.14, -0.14],
        [-0.14, 0.14],
        [0.14, 0.14],
      ];
      anchors.forEach(([ax, az]) => {
        const washer = new THREE.Mesh(
          trackGeo(new THREE.CylinderGeometry(0.028, 0.028, 0.008, 12)),
          galvMat
        );
        washer.position.set(ax, pedH - 0.009, az);
        g.add(washer);
        const nut = new THREE.Mesh(nutGeo, boltSteelMat);
        nut.scale.set(0.95, 0.9, 0.95);
        nut.position.set(ax, pedH + 0.004, az);
        g.add(nut);
        const stud = new THREE.Mesh(
          trackGeo(new THREE.CylinderGeometry(0.011, 0.011, 0.048, 8)),
          boltSteelMat
        );
        stud.position.set(ax, pedH + 0.012, az);
        g.add(stud);
      });

      // Small angular grey limestone rock sitting on concrete next to baseplate (SOP-02 photo!)
      if (withLooseRock) {
        const rock = new THREE.Mesh(
          trackGeo(new THREE.DodecahedronGeometry(0.08, 0)),
          rockMat
        );
        rock.scale.set(1.25, 0.7, 0.92);
        rock.rotation.set(0.25, 0.6, 0.15);
        rock.position.set(0.08, pedH + 0.018, 0.2);
        g.add(rock);
      }

      // Galvanized C-channel vertical post
      const postH = pipeBottomY - (pedH - 0.015) - 0.042;
      const postY = pedH - 0.015 + postH / 2;
      const web = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(0.024, postH, 0.15)),
        galvMat
      );
      web.position.set(-0.046, postY, 0);
      g.add(web);
      const fl1 = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(0.095, postH, 0.022)),
        galvMat
      );
      fl1.position.set(0, postY, 0.064);
      g.add(fl1);
      const fl2 = fl1.clone();
      fl2.position.z = -0.064;
      g.add(fl2);

      // Top galvanized C-channel saddle beam
      const saddle = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(0.18, 0.042, 0.46)),
        galvMat
      );
      saddle.position.set(0, pipeBottomY - 0.02, 0);
      g.add(saddle);

      // Curved galvanized U-bolt clamp + nuts under saddle
      const uR = pipeRadius + 0.018;
      const uBolt = new THREE.Mesh(
        trackGeo(new THREE.TorusGeometry(uR, 0.014, 10, 30, Math.PI)),
        galvMat
      );
      uBolt.position.set(0, pipeBottomY + pipeRadius, 0);
      uBolt.rotation.y = Math.PI / 2;
      g.add(uBolt);

      [-uR, uR].forEach((uz) => {
        const leg = new THREE.Mesh(
          trackGeo(new THREE.CylinderGeometry(0.014, 0.014, pipeRadius + 0.07, 10)),
          galvMat
        );
        leg.position.set(0, pipeBottomY + pipeRadius / 2 - 0.03, uz);
        g.add(leg);
        const nut = new THREE.Mesh(nutGeo, boltSteelMat);
        nut.scale.set(0.95, 0.9, 0.95);
        nut.position.set(0, pipeBottomY - 0.052, uz);
        g.add(nut);
      });

      return g;
    }

    /** Pressure Gauge (PI) with glass cover + welded steel ID tag plate */
    function buildPressureGaugeAndTag(isAngledTag = false): THREE.Group {
      const g = new THREE.Group();

      // Welded boss on front side of spool
      const boss = new THREE.Mesh(
        trackGeo(new THREE.CylinderGeometry(0.032, 0.038, 0.08, 12)),
        pipeRustDarkMat
      );
      boss.rotation.x = Math.PI / 2;
      boss.position.set(0, 0.02, 0.125);
      g.add(boss);

      const stem = new THREE.Mesh(
        trackGeo(new THREE.CylinderGeometry(0.015, 0.017, 0.08, 10)),
        bronzeValveMat
      );
      stem.position.set(0, 0.02, 0.185);
      stem.rotation.x = Math.PI / 2;
      g.add(stem);

      const bezel = new THREE.Mesh(
        trackGeo(new THREE.CylinderGeometry(0.078, 0.078, 0.044, 28)),
        gaugeBezelMat
      );
      bezel.rotation.x = Math.PI / 2;
      bezel.position.set(0, 0.02, 0.228);
      g.add(bezel);

      const dial = new THREE.Mesh(
        trackGeo(new THREE.CircleGeometry(0.068, 28)),
        gaugeDialMat
      );
      dial.position.set(0, 0.02, 0.251);
      g.add(dial);

      // Subtle glossy glass face lens
      const glass = new THREE.Mesh(
        trackGeo(new THREE.CircleGeometry(0.069, 24)),
        gaugeGlassMat
      );
      glass.position.set(0, 0.02, 0.254);
      g.add(glass);

      // Slender welded riser stem + thin steel ID tag plate clear of the gauge
      const post = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(0.022, 0.135, 0.022)),
        pipeRustDarkMat
      );
      post.position.set(0.11, 0.135, -0.02);
      g.add(post);

      const plate = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(0.2, 0.18, 0.01)),
        tagPlateMat
      );
      plate.position.set(0.11, 0.285, -0.02);
      if (isAngledTag) {
        plate.rotation.y = Math.PI * 0.36;
        plate.scale.set(0.92, 0.84, 1);
      }
      g.add(plate);

      return g;
    }

    /** High-mast industrial floodlight tower visible in field photos */
    function buildLightTower(x: number, y: number, z: number, height = 9.5): THREE.Group {
      const tg = new THREE.Group();
      tg.position.set(x, y, z);

      // Yellow safety concrete plinth
      const base = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(0.85, 0.72, 0.85)),
        yellowSafetyMat
      );
      base.position.y = 0.36;
      tg.add(base);

      // Tapered galvanized mast
      const pole = new THREE.Mesh(
        trackGeo(new THREE.CylinderGeometry(0.075, 0.145, height, 10)),
        galvMat
      );
      pole.position.y = 0.72 + height / 2;
      tg.add(pole);

      // Crossbar + dual floodlight luminaire heads
      const bar = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(1.45, 0.08, 0.08)),
        galvMat
      );
      bar.position.y = 0.72 + height;
      tg.add(bar);

      [-0.52, 0.52].forEach((lx) => {
        const lamp = new THREE.Mesh(
          trackGeo(new THREE.BoxGeometry(0.42, 0.24, 0.26)),
          darkPlasticMat
        );
        lamp.position.set(lx, 0.86 + height, 0.08);
        lamp.rotation.x = 0.42;
        tg.add(lamp);
      });

      return tg;
    }

    // === 1. ENVIRONMENT: Sky Dome, Watertight 4-Sided Sloped Concrete Dike, Terrain, Mountains, Foliage ===
    const envGroup = new THREE.Group();

    // Exact shared coordinates for the 4-sided trapezoidal concrete containment dike
    const floorY = -3.2;
    const CREST_X_MIN = -22.6;
    const CREST_X_MAX = 15.8;
    const CREST_Z_MAX = -1.65; // Front crest lip (just behind manifold centerline z=0)
    const CREST_Z_MIN = -34.8; // Rear crest lip (in front of distant spheres)
    const SLOPE_RUN = 3.8; // ~40° authentic API 650 concrete dike talud angle
    const TOE_X_MIN = CREST_X_MIN + SLOPE_RUN; // -18.8
    const TOE_X_MAX = CREST_X_MAX - SLOPE_RUN; //  12.0
    const TOE_Z_MAX = CREST_Z_MAX - SLOPE_RUN; //  -5.45
    const TOE_Z_MIN = CREST_Z_MIN + SLOPE_RUN; // -31.0

    const frontSlopeZ = (y: number) => {
      const t = Math.max(0, Math.min(1, -y / Math.abs(floorY)));
      return CREST_Z_MAX - t * SLOPE_RUN;
    };
    const frontSlopeY = (z: number) => {
      const t = Math.max(0, Math.min(1, (CREST_Z_MAX - z) / SLOPE_RUN));
      return -t * Math.abs(floorY);
    };

    // Helper: watertight mitered trapezoidal concrete wall quad with upright UVs (v=1 crest, v=0 mossy toe)
    const buildSlopedWall = (
      cA: [number, number, number],
      cB: [number, number, number],
      tB: [number, number, number],
      tA: [number, number, number]
    ) => {
      const g = new THREE.BufferGeometry();
      const positions = new Float32Array([
        ...cA, ...cB, ...tB,
        ...cA, ...tB, ...tA,
      ]);
      const uvs = new Float32Array([
        0, 1,  1, 1,  0.9, 0,
        0, 1,  0.9, 0,  0.1, 0,
      ]);
      g.setAttribute('position', new THREE.BufferAttribute(positions, 3));
      g.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
      g.computeVertexNormals();
      const mesh = new THREE.Mesh(trackGeo(g), concreteMat);
      mesh.receiveShadow = true;
      return mesh;
    };

    // Sunlit tropical sky dome with soft cumulus clouds
    const skyDome = new THREE.Mesh(
      trackGeo(new THREE.SphereGeometry(130, 32, 20)),
      skyMat
    );
    envGroup.add(skyDome);

    // Exterior ground plane with exact rectangular cutout matching dike crest opening (zero clipping!)
    const terrainShape = new THREE.Shape();
    terrainShape.moveTo(-115, -110);
    terrainShape.lineTo(115, -110);
    terrainShape.lineTo(115, 110);
    terrainShape.lineTo(-115, 110);
    terrainShape.closePath();

    // Hole in local shape XY (rotateX(-PI/2) maps local y -> world -z)
    const dikeHole = new THREE.Path();
    dikeHole.moveTo(CREST_X_MIN, -CREST_Z_MAX);
    dikeHole.lineTo(CREST_X_MAX, -CREST_Z_MAX);
    dikeHole.lineTo(CREST_X_MAX, -CREST_Z_MIN);
    dikeHole.lineTo(CREST_X_MIN, -CREST_Z_MIN);
    dikeHole.closePath();
    terrainShape.holes.push(dikeHole);

    const outerGroundGeo = trackGeo(new THREE.ShapeGeometry(terrainShape, 1));
    outerGroundGeo.rotateX(-Math.PI / 2);
    // Tile grass texture evenly across world meters
    const posAttr = outerGroundGeo.getAttribute('position');
    const uvAttr = outerGroundGeo.getAttribute('uv');
    for (let i = 0; i < posAttr.count; i++) {
      uvAttr.setXY(i, posAttr.getX(i) / 14, posAttr.getZ(i) / 14);
    }
    uvAttr.needsUpdate = true;
    const outerGround = new THREE.Mesh(outerGroundGeo, grassMat);
    outerGround.position.y = -0.04;
    outerGround.receiveShadow = true;
    envGroup.add(outerGround);

    // Exterior asphalt service road (+Z side)
    const road = new THREE.Mesh(
      trackGeo(new THREE.PlaneGeometry(92, 12.5)),
      asphaltMat
    );
    road.rotation.x = -Math.PI / 2;
    road.position.set(0, -0.015, 8.2);
    road.receiveShadow = true;
    envGroup.add(road);

    // Lush manicured grass strip along front dike crest where piping manifold sits
    const crestGrass = new THREE.Mesh(
      trackGeo(new THREE.PlaneGeometry(92, 3.65)),
      grassMat
    );
    crestGrass.rotation.x = -Math.PI / 2;
    crestGrass.position.set(0, -0.008, 0.16);
    crestGrass.receiveShadow = true;
    envGroup.add(crestGrass);

    // All 4 mitered sloped concrete dike walls (exact watertight trapezoidal containment basin!)
    envGroup.add(
      buildSlopedWall(
        [CREST_X_MIN, 0, CREST_Z_MAX],
        [CREST_X_MAX, 0, CREST_Z_MAX],
        [TOE_X_MAX, floorY, TOE_Z_MAX],
        [TOE_X_MIN, floorY, TOE_Z_MAX]
      )
    );
    envGroup.add(
      buildSlopedWall(
        [CREST_X_MAX, 0, CREST_Z_MIN],
        [CREST_X_MIN, 0, CREST_Z_MIN],
        [TOE_X_MIN, floorY, TOE_Z_MIN],
        [TOE_X_MAX, floorY, TOE_Z_MIN]
      )
    );
    envGroup.add(
      buildSlopedWall(
        [CREST_X_MAX, 0, CREST_Z_MAX],
        [CREST_X_MAX, 0, CREST_Z_MIN],
        [TOE_X_MAX, floorY, TOE_Z_MIN],
        [TOE_X_MAX, floorY, TOE_Z_MAX]
      )
    );
    envGroup.add(
      buildSlopedWall(
        [CREST_X_MIN, 0, CREST_Z_MIN],
        [CREST_X_MIN, 0, CREST_Z_MAX],
        [TOE_X_MIN, floorY, TOE_Z_MAX],
        [TOE_X_MIN, floorY, TOE_Z_MIN]
      )
    );

    // Concrete crest coping curbs around all 4 top edges (clean architectural transition)
    const curbW = 0.42;
    const curbH = 0.09;
    const basinW = CREST_X_MAX - CREST_X_MIN + curbW * 2;
    const basinD = CREST_Z_MAX - CREST_Z_MIN;
    // Leave open driveway mouth between -20.52 and -17.08 for the curved asphalt access ramp
    const rampMouthLeft = -20.52;
    const rampMouthRight = -17.08;
    const frontCurbLeftStart = CREST_X_MIN - curbW;
    const frontCurbLeft = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(rampMouthLeft - frontCurbLeftStart, curbH, curbW)),
      concreteMat
    );
    frontCurbLeft.position.set((frontCurbLeftStart + rampMouthLeft) / 2, -0.015, CREST_Z_MAX + curbW / 2 - 0.04);
    frontCurbLeft.receiveShadow = true;
    envGroup.add(frontCurbLeft);

    const frontCurbEnd = CREST_X_MAX + curbW;
    const frontCurb = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(frontCurbEnd - rampMouthRight, curbH, curbW)),
      concreteMat
    );
    frontCurb.position.set((rampMouthRight + frontCurbEnd) / 2, -0.015, CREST_Z_MAX + curbW / 2 - 0.04);
    frontCurb.receiveShadow = true;
    envGroup.add(frontCurb);

    const rearCurb = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(basinW, curbH, curbW)),
      concreteMat
    );
    rearCurb.position.set((CREST_X_MIN + CREST_X_MAX) / 2, -0.015, CREST_Z_MIN - curbW / 2 + 0.04);
    rearCurb.receiveShadow = true;
    envGroup.add(rearCurb);

    const sideCurbGeo = trackGeo(new THREE.BoxGeometry(curbW, curbH, basinD));
    const rightCurb = new THREE.Mesh(sideCurbGeo, concreteMat);
    rightCurb.position.set(CREST_X_MAX + curbW / 2 - 0.04, -0.015, (CREST_Z_MIN + CREST_Z_MAX) / 2);
    rightCurb.receiveShadow = true;
    envGroup.add(rightCurb);

    const leftCurb = rightCurb.clone();
    leftCurb.position.x = CREST_X_MIN - curbW / 2 + 0.04;
    envGroup.add(leftCurb);

    // Flat sandy/patchy-grass containment floor seated cleanly inside the 4 sloped concrete walls
    const floorW = TOE_X_MAX - TOE_X_MIN + 0.6;
    const floorD = TOE_Z_MAX - TOE_Z_MIN + 0.6;
    const dikeFloor = new THREE.Mesh(
      trackGeo(new THREE.PlaneGeometry(floorW, floorD)),
      dikeFloorMat
    );
    dikeFloor.rotation.x = -Math.PI / 2;
    dikeFloor.position.set(
      (TOE_X_MIN + TOE_X_MAX) / 2,
      floorY,
      (TOE_Z_MIN + TOE_Z_MAX) / 2
    );
    dikeFloor.receiveShadow = true;
    envGroup.add(dikeFloor);

    // Thin mossy grass strips along the inner concrete toe where wall meets basin floor (visible in field photos!)
    const toeGrassStripMat = trackMat(
      new THREE.MeshStandardMaterial({
        map: tex.grassBermsColor,
        roughness: 0.96,
        metalness: 0.0,
      })
    );
    const frontStripStartX = -13.2; // Keep clear of the compact curved dirt ramp landing on the floor
    const frontStripEndX = TOE_X_MAX + 0.2;
    const frontToeStrip = new THREE.Mesh(
      trackGeo(new THREE.PlaneGeometry(frontStripEndX - frontStripStartX, 1.35)),
      toeGrassStripMat
    );
    frontToeStrip.rotation.x = -Math.PI / 2;
    frontToeStrip.position.set((frontStripStartX + frontStripEndX) / 2, floorY + 0.012, TOE_Z_MAX - 0.62);
    frontToeStrip.receiveShadow = true;
    envGroup.add(frontToeStrip);

    const rearToeStrip = new THREE.Mesh(
      trackGeo(new THREE.PlaneGeometry(floorW - 0.2, 1.35)),
      toeGrassStripMat
    );
    rearToeStrip.rotation.x = -Math.PI / 2;
    rearToeStrip.position.set((TOE_X_MIN + TOE_X_MAX) / 2, floorY + 0.012, TOE_Z_MIN + 0.62);
    rearToeStrip.receiveShadow = true;
    envGroup.add(rearToeStrip);

    const sideToeStripGeo = trackGeo(new THREE.PlaneGeometry(1.45, floorD - 0.2));
    const rightToeStrip = new THREE.Mesh(sideToeStripGeo, toeGrassStripMat);
    rightToeStrip.rotation.x = -Math.PI / 2;
    rightToeStrip.position.set(TOE_X_MAX - 0.68, floorY + 0.012, (TOE_Z_MIN + TOE_Z_MAX) / 2);
    rightToeStrip.receiveShadow = true;
    envGroup.add(rightToeStrip);

    // Full left toe grass strip now remains completely untouched because the curved road stays clear of the left dike wall
    const leftToeStrip = rightToeStrip.clone();
    leftToeStrip.position.x = TOE_X_MIN + 0.68;
    envGroup.add(leftToeStrip);

    // Multi-layered natural rolling mountain ridges (Guatire / El Ávila horizon, zero cone/dome look!)
    const buildMountainRidge = (
      zCenter: number,
      widthSpan: number,
      baseHeight: number,
      seedPhase: number,
      colorHex: string,
      depthThickness: number
    ) => {
      const segsX = 68;
      const g = new THREE.PlaneGeometry(widthSpan, depthThickness, segsX, 4);
      g.rotateX(-Math.PI / 2);
      const p = g.getAttribute('position');
      for (let i = 0; i < p.count; i++) {
        const vx = p.getX(i);
        const vz = p.getZ(i);
        // Bell curve profile from front to back
        const rowT = 1 - Math.abs(vz) / (depthThickness * 0.5);
        const crestFalloff = Math.max(0, Math.sin(rowT * Math.PI * 0.5));
        const h =
          baseHeight *
          (0.58 +
            0.28 * Math.sin(vx * 0.042 + seedPhase) +
            0.16 * Math.sin(vx * 0.11 + seedPhase * 1.9) +
            0.09 * Math.cos(vx * 0.21 + seedPhase * 0.7));
        p.setY(i, Math.max(0, h * crestFalloff));
      }
      g.computeVertexNormals();
      const mat = trackMat(
        new THREE.MeshStandardMaterial({
          color: colorHex,
          roughness: 1,
          metalness: 0,
        })
      );
      const mesh = new THREE.Mesh(trackGeo(g), mat);
      mesh.position.set(0, -0.3, zCenter);
      return mesh;
    };
    envGroup.add(buildMountainRidge(-92, 230, 14.5, 0.4, '#6d8388', 36));
    envGroup.add(buildMountainRidge(-74, 200, 7.8, 2.2, '#5a7262', 26));

    // Distant village rooftops tucked on right foothills (exact backdrop cue from field screenshots!)
    const houseRng = seededRand(8881);
    const houseCount = 34;
    const houseGeo = trackGeo(new THREE.BoxGeometry(1.4, 0.75, 1.0));
    const houseMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: '#ffffff',
        roughness: 0.92,
        metalness: 0,
      })
    );
    const village = new THREE.InstancedMesh(houseGeo, houseMat, houseCount);
    const dummy = new THREE.Object3D();
    const tint = new THREE.Color();
    for (let i = 0; i < houseCount; i++) {
      const hx = 22 + houseRng() * 44;
      const hz = -52 - houseRng() * 14;
      const hy = 0.25 + houseRng() * 0.9;
      dummy.position.set(hx, hy, hz);
      dummy.scale.set(0.75 + houseRng() * 0.95, 0.65 + houseRng() * 0.85, 0.7 + houseRng() * 0.7);
      dummy.rotation.set(0, houseRng() * Math.PI, 0);
      dummy.updateMatrix();
      village.setMatrixAt(i, dummy.matrix);
      const isRoof = houseRng() > 0.55;
      tint.set(isRoof ? '#9e624c' : '#dedbd2');
      village.setColorAt(i, tint);
    }
    village.instanceMatrix.needsUpdate = true;
    if (village.instanceColor) village.instanceColor.needsUpdate = true;
    village.computeBoundingSphere();
    envGroup.add(village);

    // Denser instanced tropical tree line behind rear dike
    const treeRng = seededRand(4242);
    const treeCount = 72;
    const crownGeo = trackGeo(new THREE.IcosahedronGeometry(1.9, 1));
    const crownMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: '#ffffff',
        roughness: 0.94,
        metalness: 0.0,
      })
    );
    const treeCrowns = new THREE.InstancedMesh(crownGeo, crownMat, treeCount);
    for (let i = 0; i < treeCount; i++) {
      const tx = -48 + treeRng() * 102;
      const tz = -42 - treeRng() * 24;
      const sc = 0.72 + treeRng() * 1.1;
      dummy.position.set(tx, 1.45 * sc, tz);
      dummy.scale.set(sc * 1.18, sc * (0.68 + treeRng() * 0.26), sc);
      dummy.rotation.set(0, treeRng() * Math.PI * 2, 0);
      dummy.updateMatrix();
      treeCrowns.setMatrixAt(i, dummy.matrix);
      tint.setHSL(0.26 + (treeRng() - 0.5) * 0.05, 0.3 + treeRng() * 0.14, 0.24 + treeRng() * 0.11);
      treeCrowns.setColorAt(i, tint);
    }
    treeCrowns.instanceMatrix.needsUpdate = true;
    if (treeCrowns.instanceColor) treeCrowns.instanceColor.needsUpdate = true;
    treeCrowns.computeBoundingSphere();
    envGroup.add(treeCrowns);

    // Instanced grass tufts & creeping weeds along front crest curb, pedestals & inner dike toe
    const tuftRng = seededRand(7777);
    const tuftCount = 210;
    const tuftGeo = trackGeo(new THREE.ConeGeometry(0.08, 0.16, 4));
    const tuftMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: '#ffffff',
        roughness: 0.96,
        metalness: 0.0,
      })
    );
    const grassTufts = new THREE.InstancedMesh(tuftGeo, tuftMat, tuftCount);
    for (let i = 0; i < tuftCount; i++) {
      let gx: number;
      let gy = 0;
      let gz: number;
      if (i < 95) {
        // Along asphalt crest edge, front curb & manifold
        gx = -8.5 + tuftRng() * 19;
        gz = CREST_Z_MAX + 0.08 + tuftRng() * 3.45;
      } else if (i < 135) {
        // Clustered around SOP-01 and SOP-02 concrete footings
        const aroundRight = i % 2 === 0;
        const cx = aroundRight ? 3.2 : -2.42;
        gx = cx + (tuftRng() - 0.5) * 1.15;
        gz = (tuftRng() - 0.5) * 1.15;
      } else {
        // Along the inner concrete toe of the front & right sloped dike walls!
        gy = floorY;
        if (i % 2 === 0) {
          gx = -16 + tuftRng() * 27.5;
          gz = TOE_Z_MAX - 0.18 - tuftRng() * 1.25;
        } else {
          gx = TOE_X_MAX - 0.18 - tuftRng() * 1.35;
          gz = TOE_Z_MIN + 1 + tuftRng() * (TOE_Z_MAX - TOE_Z_MIN - 2);
        }
      }
      const sc = 0.68 + tuftRng() * 0.92;
      dummy.position.set(gx, gy + 0.04 * sc, gz);
      dummy.scale.set(sc * (0.8 + tuftRng() * 0.5), sc, sc * 0.8);
      dummy.rotation.set((tuftRng() - 0.5) * 0.28, tuftRng() * Math.PI * 2, (tuftRng() - 0.5) * 0.28);
      dummy.updateMatrix();
      grassTufts.setMatrixAt(i, dummy.matrix);
      tint.setHSL(0.24 + (tuftRng() - 0.5) * 0.05, 0.38 + tuftRng() * 0.14, 0.26 + tuftRng() * 0.11);
      grassTufts.setColorAt(i, tint);
    }
    grassTufts.instanceMatrix.needsUpdate = true;
    if (grassTufts.instanceColor) grassTufts.instanceColor.needsUpdate = true;
    grassTufts.computeBoundingSphere();
    envGroup.add(grassTufts);

    // Two distant white-dome storage spheres with cross-braced structural legs & catwalk railings
    const sphereCoords: Array<[number, number]> = [
      [11.2, -41.5],
      [22.4, -38.8],
    ];
    sphereCoords.forEach(([sx, sz]) => {
      const sg = new THREE.Group();
      sg.position.set(sx, 2.3, sz);
      const dome = new THREE.Mesh(
        trackGeo(new THREE.SphereGeometry(3.85, 32, 24)),
        sphereMat
      );
      sg.add(dome);

      // Top vent nozzle + guardrail ring
      const topRail = new THREE.Mesh(
        trackGeo(new THREE.TorusGeometry(1.5, 0.04, 6, 24)),
        galvMat
      );
      topRail.rotation.x = Math.PI / 2;
      topRail.position.y = 3.85;
      sg.add(topRail);
      const vent = new THREE.Mesh(
        trackGeo(new THREE.CylinderGeometry(0.18, 0.22, 0.65, 12)),
        galvMat
      );
      vent.position.y = 4.05;
      sg.add(vent);

      // Equatorial weld seam ring
      const eq = new THREE.Mesh(
        trackGeo(new THREE.TorusGeometry(3.86, 0.03, 6, 36)),
        galvMat
      );
      eq.rotation.x = Math.PI / 2;
      sg.add(eq);

      // 6 support legs with X-bracing rods
      for (let i = 0; i < 6; i++) {
        const ang = (i / 6) * Math.PI * 2;
        const lx = Math.cos(ang) * 3.45;
        const lz = Math.sin(ang) * 3.45;
        const leg = new THREE.Mesh(
          trackGeo(new THREE.CylinderGeometry(0.15, 0.16, 4.4, 8)),
          galvMat
        );
        leg.position.set(lx, -2.0, lz);
        sg.add(leg);

        // X-brace tie rod to next leg
        const nAng = ((i + 1) / 6) * Math.PI * 2;
        const nx = Math.cos(nAng) * 3.45;
        const nz = Math.sin(nAng) * 3.45;
        const pA = new THREE.Vector3(lx, -0.5, lz);
        const pB = new THREE.Vector3(nx, -3.1, nz);
        const dir = pB.clone().sub(pA);
        const brace = new THREE.Mesh(
          trackGeo(new THREE.CylinderGeometry(0.032, 0.032, dir.length(), 6)),
          galvMat
        );
        brace.position.copy(pA).addScaledVector(dir, 0.5);
        brace.quaternion.setFromUnitVectors(_upVec, dir.normalize());
        sg.add(brace);
      }
      envGroup.add(sg);
    });

    // High-mast floodlight towers visible across Photos 1, 2, 3 & 6
    envGroup.add(buildLightTower(15.2, -0.1, -39.5, 9.2));
    envGroup.add(buildLightTower(29.5, -0.1, -40.5, 9.0));
    envGroup.add(buildLightTower(-22.0, -0.1, -37.5, 9.0));

    // Yellow steel platform guardrail on rear-left berm (visible in Photo 1!)
    const rearRail = new THREE.Group();
    rearRail.position.set(-10.5, 0.55, -37.5);
    const rrTop = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(7.2, 0.08, 0.08)),
      yellowSafetyMat
    );
    rrTop.position.y = 0.95;
    rearRail.add(rrTop);
    const rrMid = rrTop.clone();
    rrMid.position.y = 0.5;
    rearRail.add(rrMid);
    for (let i = 0; i < 6; i++) {
      const p = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(0.08, 1.0, 0.08)),
        yellowSafetyMat
      );
      p.position.set(-3.4 + i * 1.36, 0.5, 0);
      rearRail.add(p);
    }
    envGroup.add(rearRail);

    // Distant blue drum visible in Photo 1
    const drum = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.32, 0.32, 0.92, 16)),
      blueDrumMat
    );
    drum.position.set(14.8, 0.46, -34.2);
    envGroup.add(drum);

    // Subtle galvanized industrial perimeter fence posts & top rail behind rear dike
    const fenceZ = -36.8;
    const fenceRail = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(58, 0.045, 0.045)),
      galvMat
    );
    fenceRail.position.set(2, 1.85, fenceZ);
    envGroup.add(fenceRail);
    const fenceMidRail = fenceRail.clone();
    fenceMidRail.position.y = 0.95;
    envGroup.add(fenceMidRail);
    for (let fx = -26; fx <= 30; fx += 4.0) {
      const fPost = new THREE.Mesh(
        trackGeo(new THREE.CylinderGeometry(0.032, 0.035, 1.92, 8)),
        galvMat
      );
      fPost.position.set(fx, 0.92, fenceZ);
      envGroup.add(fPost);
    }

    // Scattered crushed limestone pebbles around SOP-01, SOP-02, front dike curb & tank apron
    const stoneRng = seededRand(9921);
    const stoneCount = 110;
    const stoneGeo = trackGeo(new THREE.DodecahedronGeometry(0.042, 0));
    const stones = new THREE.InstancedMesh(stoneGeo, rockMat, stoneCount);
    for (let i = 0; i < stoneCount; i++) {
      let sx: number;
      let sy = 0.015;
      let sz: number;
      if (i < 55) {
        // Around concrete footings & crest curb
        sx = -5.5 + stoneRng() * 12.5;
        sz = CREST_Z_MAX + 0.08 + stoneRng() * 2.2;
      } else {
        // Around Tank T23-01 ringwall perimeter on sandy floor
        const ang = stoneRng() * Math.PI * 2;
        const dist = 10.25 + stoneRng() * 2.2;
        sx = -7.0 + Math.cos(ang) * dist;
        sz = -18.2 + Math.sin(ang) * dist;
        sy = floorY + 0.015;
      }
      const sc = 0.6 + stoneRng() * 1.1;
      dummy.position.set(sx, sy, sz);
      dummy.scale.set(sc * 1.25, sc * 0.55, sc * 0.9);
      dummy.rotation.set(stoneRng() * Math.PI, stoneRng() * Math.PI, stoneRng() * Math.PI);
      dummy.updateMatrix();
      stones.setMatrixAt(i, dummy.matrix);
    }
    stones.instanceMatrix.needsUpdate = true;
    stones.computeBoundingSphere();
    envGroup.add(stones);

    scene.add(envGroup);

    // === 2. TANK T-23-01 (Detailed shell, ringwall, blue bottom band, spiral stair, handrail, manway, blind cover, bin) ===
    const tankGroup = new THREE.Group();
    const tankX = -7.0;
    const tankZ = -18.2;
    const tankR = 9.2;
    const tankH = 9.8;
    tankGroup.position.set(tankX, floorY, tankZ);

    // Ground contact shadow under ringwall
    const tankShadow = new THREE.Mesh(
      trackGeo(new THREE.PlaneGeometry(tankR * 2.55, tankR * 2.55)),
      contactShadowMat
    );
    tankShadow.rotation.x = -Math.PI / 2;
    tankShadow.position.set(0, 0.015, 0);
    tankGroup.add(tankShadow);

    // Concrete ringwall foundation pad
    const ringPad = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(tankR + 0.9, tankR + 1.05, 0.18, 56)),
      concreteMat
    );
    ringPad.position.set(0, 0.09, 0);
    tankGroup.add(ringPad);

    // Cylindrical steel shell with vertical rust + weld courses + blue bottom band + T23-01 stencil facing camera
    const shell = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(tankR, tankR, tankH, 64, 1, false)),
      tankShellMat
    );
    shell.position.set(0, tankH / 2 + 0.12, 0);
    shell.rotation.y = 0.0;
    tankGroup.add(shell);

    // Conical roof + top shell wind-girder stiffening ring + roof vents
    const windGirder = new THREE.Mesh(
      trackGeo(new THREE.TorusGeometry(tankR + 0.07, 0.065, 8, 64)),
      pipeRustDarkMat
    );
    windGirder.rotation.x = Math.PI / 2;
    windGirder.position.set(0, tankH - 0.12, 0);
    tankGroup.add(windGirder);

    const roof = new THREE.Mesh(
      trackGeo(new THREE.ConeGeometry(tankR + 0.1, 1.38, 56)),
      tankShellMat
    );
    roof.position.set(0, tankH + 0.78, 0);
    tankGroup.add(roof);

    // Conical roof gooseneck vent & gauge hatch
    [
      [3.4, 2.2],
      [-2.8, 3.6],
    ].forEach(([vx, vz]) => {
      const ventStem = new THREE.Mesh(
        trackGeo(new THREE.CylinderGeometry(0.14, 0.16, 0.55, 14)),
        galvMat
      );
      ventStem.position.set(vx, tankH + 1.05, vz);
      tankGroup.add(ventStem);
      const ventCap = new THREE.Mesh(
        trackGeo(new THREE.ConeGeometry(0.28, 0.18, 16)),
        galvMat
      );
      ventCap.position.set(vx, tankH + 1.38, vz);
      tankGroup.add(ventCap);
    });

    // Blue top perimeter guardrail + toe board
    const railTop = new THREE.Mesh(
      trackGeo(new THREE.TorusGeometry(tankR - 0.1, 0.052, 8, 72)),
      railMat
    );
    railTop.rotation.x = Math.PI / 2;
    railTop.position.set(0, tankH + 1.15, 0);
    tankGroup.add(railTop);
    const railMid = railTop.clone();
    railMid.position.y = tankH + 0.68;
    tankGroup.add(railMid);
    const toeBoard = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(tankR - 0.04, tankR - 0.04, 0.16, 56, 1, true)),
      railMat
    );
    toeBoard.position.set(0, tankH + 0.22, 0);
    tankGroup.add(toeBoard);
    for (let i = 0; i < 40; i++) {
      const ang = (i / 40) * Math.PI * 2;
      const post = new THREE.Mesh(
        trackGeo(new THREE.CylinderGeometry(0.035, 0.035, 1.12, 6)),
        railMat
      );
      post.position.set(
        Math.cos(ang) * (tankR - 0.1),
        tankH + 0.65,
        Math.sin(ang) * (tankR - 0.1)
      );
      tankGroup.add(post);
    }

    // External spiral staircase with continuous outer curved handrail, mid-rail & stringer
    const stairSteps = 30;
    const outerHandPts: THREE.Vector3[] = [];
    const outerMidPts: THREE.Vector3[] = [];
    const stringerPts: THREE.Vector3[] = [];
    for (let i = 0; i < stairSteps; i++) {
      const t = i / (stairSteps - 1);
      const ang = Math.PI * 0.94 - t * 0.66;
      const sy = 0.55 + t * (tankH - 0.35);
      const tread = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(0.98, 0.06, 0.34)),
        stairMat
      );
      tread.position.set(
        Math.cos(ang) * (tankR + 0.5),
        sy,
        Math.sin(ang) * (tankR + 0.5)
      );
      tread.rotation.y = -ang;
      tankGroup.add(tread);

      const post = new THREE.Mesh(
        trackGeo(new THREE.CylinderGeometry(0.025, 0.025, 0.98, 6)),
        railMat
      );
      const rx = Math.cos(ang) * (tankR + 0.96);
      const rz = Math.sin(ang) * (tankR + 0.96);
      post.position.set(rx, sy + 0.49, rz);
      tankGroup.add(post);

      outerHandPts.push(new THREE.Vector3(rx, sy + 0.96, rz));
      outerMidPts.push(new THREE.Vector3(rx, sy + 0.5, rz));
      stringerPts.push(new THREE.Vector3(rx, sy, rz));
    }
    [outerHandPts, outerMidPts, stringerPts].forEach((pts, idx) => {
      const curve = new THREE.CatmullRomCurve3(pts);
      const rad = idx === 2 ? 0.045 : 0.028;
      const tube = new THREE.Mesh(
        trackGeo(new THREE.TubeGeometry(curve, 36, rad, 8, false)),
        idx === 2 ? stairMat : railMat
      );
      tankGroup.add(tube);
    });

    // Vertical galvanized level-gauge/foam riser on front shell with brackets & base box
    const shellRiser = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.075, 0.075, tankH, 12)),
      galvMat
    );
    shellRiser.position.set(2.2, tankH / 2 + 0.2, tankR - 0.04);
    tankGroup.add(shellRiser);
    for (let y = 1.6; y < tankH; y += 2.0) {
      const brk = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(0.24, 0.08, 0.28)),
        galvMat
      );
      brk.position.set(2.2, y, tankR - 0.1);
      tankGroup.add(brk);
    }
    const baseBox = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.45, 0.62, 0.36)),
      galvMat
    );
    baseBox.position.set(2.2, 0.48, tankR + 0.18);
    tankGroup.add(baseBox);

    // Concrete landing pad at foot of spiral staircase
    const stairBaseAng = Math.PI * 0.94;
    const stairPad = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(1.15, 0.22, 1.15)),
      concreteMat
    );
    stairPad.position.set(
      Math.cos(stairBaseAng) * (tankR + 0.52),
      0.11,
      Math.sin(stairBaseAng) * (tankR + 0.52)
    );
    stairPad.rotation.y = -stairBaseAng;
    tankGroup.add(stairPad);

    // Lower shell manway (dark cavity + cream bolted collar + 16 hex flange bolts)
    const manway = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.45, 0.45, 0.65, 24)),
      darkPlasticMat
    );
    manway.rotation.x = Math.PI / 2;
    manway.position.set(-0.6, 0.95, tankR + 0.16);
    tankGroup.add(manway);

    const manwayCollar = new THREE.Mesh(
      trackGeo(new THREE.TorusGeometry(0.48, 0.07, 10, 28)),
      valveCreamMat
    );
    manwayCollar.position.set(-0.6, 0.95, tankR + 0.44);
    tankGroup.add(manwayCollar);

    for (let b = 0; b < 16; b++) {
      const ang = (b / 16) * Math.PI * 2;
      const mb = new THREE.Mesh(nutGeo, boltSteelMat);
      mb.scale.setScalar(0.9);
      mb.rotation.x = Math.PI / 2;
      mb.position.set(
        -0.6 + Math.cos(ang) * 0.48,
        0.95 + Math.sin(ang) * 0.48,
        tankR + 0.51
      );
      tankGroup.add(mb);
    }

    // Leaning circular blind cover plate beside manway (literally visible in Photo 6!)
    const blindCover = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.44, 0.44, 0.06, 24)),
      pipeRustMat
    );
    blindCover.rotation.x = Math.PI / 2 - 0.18;
    blindCover.position.set(1.15, 0.56, tankR + 0.26);
    tankGroup.add(blindCover);

    // Black cylindrical waste bin sitting on left ringwall apron (Photo 6!)
    const bin = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.32, 0.26, 0.88, 16)),
      darkPlasticMat
    );
    bin.position.set(-tankR - 0.12, 0.62, 1.5);
    tankGroup.add(bin);

    // Lower flanged fire-water inlet emerging vertically from buried floor with UPRIGHT OS&Y gate valve (llave de compuerta)
    const inletLocalZ = 3.2;
    const shellLocalX = Math.sqrt(tankR * tankR - inletLocalZ * inletLocalZ); // flush with curved shell
    const inletLocalY = 0.44;
    const riserLocalX = shellLocalX + 1.58; // ~10.20

    // Curved API 650 reinforcing pad (repad) welded to tank shell around nozzle
    const repad = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.34, 0.34, 0.04, 24)),
      pipeRustDarkMat
    );
    repad.rotation.z = Math.PI / 2;
    repad.position.set(shellLocalX - 0.01, inletLocalY, inletLocalZ);
    tankGroup.add(repad);

    // Nozzle stub welded flush into lower blue band of tank shell + weld bead
    const baseStub = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.118, 0.118, 0.56, 22)),
      pipeRustMat
    );
    baseStub.rotation.z = Math.PI / 2;
    baseStub.position.set(shellLocalX + 0.24, inletLocalY, inletLocalZ);
    tankGroup.add(baseStub);
    addFlange(
      tankGroup,
      0.22,
      0.04,
      8,
      [shellLocalX + 0.06, inletLocalY, inletLocalZ],
      [0, 0, Math.PI / 2]
    );
    addFlange(
      tankGroup,
      0.215,
      0.036,
      8,
      [shellLocalX + 0.5, inletLocalY, inletLocalZ],
      [0, 0, Math.PI / 2],
      flangeMat,
      false
    );

    // Flanged OS&Y Gate Valve (llave de compuerta) standing STRAIGHT UPRIGHT (handwheel on top +Y)
    const tankGateValve = buildGateValve(0.95, valveCreamMat, false);
    tankGateValve.position.set(shellLocalX + 0.74, inletLocalY, inletLocalZ);
    tankGateValve.rotation.x = -Math.PI / 2; // straight upright: bonnet, stem & handwheel point +Y
    tankGroup.add(tankGateValve);

    // Paired bolted flange on outlet side of gate valve
    addFlange(
      tankGroup,
      0.215,
      0.036,
      8,
      [shellLocalX + 0.98, inletLocalY, inletLocalZ],
      [0, 0, Math.PI / 2],
      flangeMat,
      false
    );

    // Curved 90° elbow rising straight out of buried containment floor into gate valve
    const tankRiserCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(riserLocalX, -0.38, inletLocalZ),
      new THREE.Vector3(riserLocalX, 0.18, inletLocalZ),
      new THREE.Vector3(riserLocalX - 0.16, inletLocalY - 0.02, inletLocalZ),
      new THREE.Vector3(shellLocalX + 0.98, inletLocalY, inletLocalZ),
    ]);
    const tankRiserPipe = new THREE.Mesh(
      trackGeo(new THREE.TubeGeometry(tankRiserCurve, 28, 0.118, 22, false)),
      pipeRustMat
    );
    tankGroup.add(tankRiserPipe);

    // Concrete collar where buried fire line emerges at tank apron + small saddle block under valve
    const tankFloorCollar = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.24, 0.28, 0.08, 20)),
      concreteMat
    );
    tankFloorCollar.position.set(riserLocalX, 0.04, inletLocalZ);
    tankGroup.add(tankFloorCollar);

    const valveSupportBlock = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.32, 0.24, 0.34)),
      concreteMat
    );
    valveSupportBlock.position.set(shellLocalX + 0.74, 0.12, inletLocalZ);
    tankGroup.add(valveSupportBlock);

    registerComponent('tank-t2301', tankGroup);

    // === 3. FIRE-FIGHTING PIPING MANIFOLD (Faithful 1:1 Layout from all 6 Field Photos) ===
    const mainPipeY = 1.62;
    const upperBranchY = 1.98;
    const lowerBranchY = 1.26;
    const inletX = -3.25;
    const leftHeaderX = -1.1;
    const rightHeaderX = 2.25;

    // 3.1 Acometida Vertical Principal (Riser)
    const riserGroup = new THREE.Group();
    const riserPipe = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.165, 0.165, 0.88, 28)),
      pipeRustMat
    );
    riserPipe.position.set(inletX, 0.34, 0);
    riserGroup.add(riserPipe);
    // Ground collar ring
    const riserCollar = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.21, 0.22, 0.06, 20)),
      concreteMat
    );
    riserCollar.position.set(inletX, 0.02, 0);
    riserGroup.add(riserCollar);
    registerComponent('riser-inlet', riserGroup);

    // 3.2 Main White/Cream Gate Valve (V-01) mounted vertically on inlet riser, angled ~30° toward the right (+X)
    const v01Group = new THREE.Group();
    const v01Pivot = new THREE.Group();
    v01Pivot.position.set(inletX, 1.0, 0);
    v01Pivot.rotation.y = Math.PI / 6; // +30° toward right side of manifold
    const v01 = buildGateValve(1.18, valveCreamMat, true);
    v01.rotation.z = Math.PI / 2;
    v01Pivot.add(v01);
    v01Group.add(v01Pivot);
    registerComponent('valve-main-gate', v01Group);

    // 3.3 Inlet Flanged Tee + Horizontal spool toward left header
    const teeGroup = new THREE.Group();
    const teeVert = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.148, 0.148, 0.56, 26)),
      pipeRustMat
    );
    teeVert.position.set(inletX, 1.48, 0);
    teeGroup.add(teeVert);

    const teeHoriz = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.148, 0.148, 2.34, 28)),
      pipeRustMat
    );
    teeHoriz.rotation.z = Math.PI / 2;
    teeHoriz.position.set(inletX + 0.62, mainPipeY, 0);
    teeGroup.add(teeHoriz);

    // Weld bead saddle at tee junction
    addWeldBead(teeGroup, 0.155, [inletX, 1.5, 0], [Math.PI / 2, 0, 0]);
    // Left flange facing V-86 reducer
    addPairedFlange(teeGroup, 0.245, 0.04, 8, [inletX - 0.56, mainPipeY, 0], [0, 0, Math.PI / 2]);
    // Paired flange before left header
    addPairedFlange(teeGroup, 0.255, 0.042, 8, [leftHeaderX - 0.53, mainPipeY, 0], [0, 0, Math.PI / 2]);
    // Concentric reducer into left header
    const redIn = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.22, 0.148, 0.44, 26)),
      pipeRustMat
    );
    redIn.rotation.z = -Math.PI / 2;
    redIn.position.set(leftHeaderX - 0.28, mainPipeY, 0);
    teeGroup.add(redIn);
    addWeldBead(teeGroup, 0.222, [leftHeaderX - 0.09, mainPipeY, 0], [0, Math.PI / 2, 0]);
    registerComponent('tee-inlet', teeGroup);

    // 3.4 Extreme Left Valve V-86 with concentric reducer, V-86 stencil & chained blind cap
    const v86Group = new THREE.Group();
    const redV86 = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.148, 0.075, 0.36, 22)),
      pipeRustMat
    );
    redV86.rotation.z = Math.PI / 2;
    redV86.position.set(inletX - 0.74, mainPipeY, 0);
    v86Group.add(redV86);

    // Dark stenciled "V-86" label on side of reducer (visible in Photo 1!)
    const v86Label = new THREE.Mesh(
      trackGeo(new THREE.PlaneGeometry(0.16, 0.062)),
      v86StencilMat
    );
    v86Label.position.set(inletX - 0.71, mainPipeY + 0.01, 0.128);
    v86Label.rotation.y = -0.18;
    v86Group.add(v86Label);

    addPairedFlange(v86Group, 0.182, 0.036, 8, [inletX - 0.94, mainPipeY, 0], [0, 0, Math.PI / 2]);

    // Short bronze inlet neck connecting paired flange seamlessly to V-86 body
    const v86Neck = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.062, 0.068, 0.22, 20)),
      bronzeValveMat
    );
    v86Neck.rotation.z = Math.PI / 2;
    v86Neck.position.set(inletX - 1.06, mainPipeY, 0);
    v86Group.add(v86Neck);

    // Upright orientation: black handwheel pointing straight UP (+Y), outlet cap & chain pointing LEFT (-X)
    const v86Body = buildSmallDrainValve(1.22, false);
    v86Body.position.set(inletX - 1.18, mainPipeY, 0);
    v86Body.rotation.set(0, -Math.PI / 2, 0);
    v86Group.add(v86Body);

    // End cap + hanging chain arc on outer left tip (-X)
    const endCap = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.066, 0.066, 0.06, 18)),
      bronzeValveMat
    );
    endCap.rotation.z = Math.PI / 2;
    endCap.position.set(inletX - 1.36, mainPipeY - 0.024, 0);
    v86Group.add(endCap);

    const chainCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(inletX - 1.36, mainPipeY - 0.075, 0),
      new THREE.Vector3(inletX - 1.27, mainPipeY - 0.21, 0.02),
      new THREE.Vector3(inletX - 1.18, mainPipeY - 0.1, 0),
    ]);
    const chain = new THREE.Mesh(
      trackGeo(new THREE.TubeGeometry(chainCurve, 14, 0.008, 6, false)),
      boltSteelMat
    );
    v86Group.add(chain);
    registerComponent('valve-v86', v86Group);

    // 3.5 Left Support Pedestal (SOP-01)
    const sop1 = buildPipeSupport(-2.42, mainPipeY - 0.148, 0.15, false);
    registerComponent('support-left', sop1);

    // 3.6 Left Vertical Collector Header (CAB-01) + ellipsoidal caps + welds + flat tie-bars
    const cab1Group = new THREE.Group();
    const hdrRadius = 0.212;
    const hdrBody = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(hdrRadius, hdrRadius, 1.56, 32)),
      pipeRustMat
    );
    hdrBody.position.set(leftHeaderX, 1.62, 0);
    cab1Group.add(hdrBody);

    const hdrTopCap = new THREE.Mesh(
      trackGeo(new THREE.SphereGeometry(hdrRadius, 28, 18, 0, Math.PI * 2, 0, Math.PI / 2)),
      pipeRustMat
    );
    hdrTopCap.scale.set(1, 0.65, 1);
    hdrTopCap.position.set(leftHeaderX, 2.4, 0);
    cab1Group.add(hdrTopCap);
    addWeldBead(cab1Group, hdrRadius + 0.004, [leftHeaderX, 2.4, 0], [Math.PI / 2, 0, 0]);

    const hdrBotCap = new THREE.Mesh(
      trackGeo(
        new THREE.SphereGeometry(hdrRadius, 28, 18, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2)
      ),
      pipeRustMat
    );
    hdrBotCap.scale.set(1, 0.62, 1);
    hdrBotCap.position.set(leftHeaderX, 0.84, 0);
    cab1Group.add(hdrBotCap);
    addWeldBead(cab1Group, hdrRadius + 0.004, [leftHeaderX, 0.84, 0], [Math.PI / 2, 0, 0]);

    // Upper & Lower welded flat steel tie-straps spanning between both headers
    const tieLen = rightHeaderX - leftHeaderX - hdrRadius * 1.55;
    const tieUpper = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(tieLen, 0.048, 0.024)),
      pipeRustDarkMat
    );
    tieUpper.position.set((leftHeaderX + rightHeaderX) / 2, 2.38, 0);
    cab1Group.add(tieUpper);

    const tieLower = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(tieLen, 0.048, 0.024)),
      pipeRustDarkMat
    );
    tieLower.position.set((leftHeaderX + rightHeaderX) / 2, 0.88, 0);
    cab1Group.add(tieLower);
    registerComponent('header-left', cab1Group);

    // Bottom drain valve on left header (DRN-01)
    const drn1Group = new THREE.Group();
    const drn1Stem = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.032, 0.032, 0.24, 10)),
      pipeRustDarkMat
    );
    drn1Stem.position.set(leftHeaderX, 0.62, 0);
    drn1Group.add(drn1Stem);
    const drn1Union = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.048, 0.048, 0.04, 6)),
      boltSteelMat
    );
    drn1Union.position.set(leftHeaderX, 0.56, 0);
    drn1Group.add(drn1Union);
    const drn1Valve = buildSmallDrainValve(0.75, false);
    drn1Valve.position.set(leftHeaderX, 0.44, 0);
    drn1Valve.rotation.x = Math.PI;
    drn1Group.add(drn1Valve);
    registerComponent('drain-left', drn1Group);

    // 3.7 Helper to build each Parallel Branch (Upper & Lower)
    function buildBranch(
      y: number,
      valveId: string,
      piId: string,
      checkId: string,
      isAngledTag: boolean
    ) {
      // Stub out of left header + weld bead + Gate Valve
      const vGroup = new THREE.Group();
      const stubL = new THREE.Mesh(
        trackGeo(new THREE.CylinderGeometry(0.112, 0.112, 0.58, 22)),
        pipeRustMat
      );
      stubL.rotation.z = Math.PI / 2;
      stubL.position.set(leftHeaderX + 0.34, y, 0);
      vGroup.add(stubL);
      addWeldBead(vGroup, 0.12, [leftHeaderX + hdrRadius * 0.92, y, 0], [0, Math.PI / 2, 0]);

      const gv = buildGateValve(0.95, valveCreamMat, false);
      gv.position.set(-0.22, y, 0);
      vGroup.add(gv);
      registerComponent(valveId, vGroup);

      // Spool with Pressure Gauge (PI) + glass lens + welded metal ID plate
      const piGroup = new THREE.Group();
      const spool = new THREE.Mesh(
        trackGeo(new THREE.CylinderGeometry(0.112, 0.112, 0.96, 24)),
        pipeRustMat
      );
      spool.rotation.z = Math.PI / 2;
      spool.position.set(0.47, y, 0);
      piGroup.add(spool);

      const gaugeAssy = buildPressureGaugeAndTag(isAngledTag);
      gaugeAssy.position.set(0.32, y, 0);
      piGroup.add(gaugeAssy);
      registerComponent(piId, piGroup);

      // ANACO Swing Check Valve → stub + weld bead into right header
      const ckGroup = new THREE.Group();
      const ck = buildAnacoCheckValve(1.06);
      ck.position.set(1.28, y, 0);
      ckGroup.add(ck);

      const stubR = new THREE.Mesh(
        trackGeo(new THREE.CylinderGeometry(0.12, 0.12, 0.62, 22)),
        pipeRustMat
      );
      stubR.rotation.z = Math.PI / 2;
      stubR.position.set(1.88, y, 0);
      ckGroup.add(stubR);
      addWeldBead(ckGroup, 0.126, [rightHeaderX - hdrRadius * 0.92, y, 0], [0, Math.PI / 2, 0]);
      registerComponent(checkId, ckGroup);
    }

    buildBranch(upperBranchY, 'valve-branch-upper', 'pi-upper', 'check-upper', false);
    buildBranch(lowerBranchY, 'valve-branch-lower', 'pi-lower', 'check-lower', true);

    // 3.8 Right Vertical Collector Header (CAB-02) + caps + weld beads + Drain Valve
    const cab2Group = new THREE.Group();
    const hdr2Body = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(hdrRadius, hdrRadius, 1.56, 32)),
      pipeRustMat
    );
    hdr2Body.position.set(rightHeaderX, 1.62, 0);
    cab2Group.add(hdr2Body);

    const hdr2Top = hdrTopCap.clone();
    hdr2Top.position.set(rightHeaderX, 2.4, 0);
    cab2Group.add(hdr2Top);
    addWeldBead(cab2Group, hdrRadius + 0.004, [rightHeaderX, 2.4, 0], [Math.PI / 2, 0, 0]);

    const hdr2Bot = hdrBotCap.clone();
    hdr2Bot.position.set(rightHeaderX, 0.84, 0);
    cab2Group.add(hdr2Bot);
    addWeldBead(cab2Group, hdrRadius + 0.004, [rightHeaderX, 0.84, 0], [Math.PI / 2, 0, 0]);

    // Bottom drain DRN-02
    const drn2Stem = drn1Stem.clone();
    drn2Stem.position.set(rightHeaderX, 0.62, 0);
    cab2Group.add(drn2Stem);
    const drn2Union = drn1Union.clone();
    drn2Union.position.set(rightHeaderX, 0.56, 0);
    cab2Group.add(drn2Union);
    const drn2Valve = buildSmallDrainValve(0.75, false);
    drn2Valve.position.set(rightHeaderX, 0.44, 0);
    drn2Valve.rotation.x = Math.PI;
    cab2Group.add(drn2Valve);

    // Concentric reducer exiting right header + paired bolted flange
    const redOut = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.148, 0.22, 0.44, 26)),
      pipeRustMat
    );
    redOut.rotation.z = -Math.PI / 2;
    redOut.position.set(rightHeaderX + 0.28, mainPipeY, 0);
    cab2Group.add(redOut);
    addWeldBead(cab2Group, 0.222, [rightHeaderX + 0.09, mainPipeY, 0], [0, Math.PI / 2, 0]);
    addPairedFlange(cab2Group, 0.255, 0.042, 8, [rightHeaderX + 0.53, mainPipeY, 0], [0, 0, Math.PI / 2]);
    registerComponent('header-right', cab2Group);

    // 3.9 Right Support Pedestal (SOP-02) with the loose limestone rock
    const sop2 = buildPipeSupport(3.2, mainPipeY - 0.148, 0.15, true);
    registerComponent('support-right', sop2);

    // 3.10 Outgoing Horizontal Run + U-Bend Drop Loop parallel to front sloped concrete wall, diving underground at the dike toe
    const elbowGroup = new THREE.Group();
    const outRunCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(rightHeaderX + 0.57, mainPipeY, 0),
      new THREE.Vector3(3.6, mainPipeY, 0),
      new THREE.Vector3(4.92, mainPipeY, 0),
      new THREE.Vector3(5.46, mainPipeY - 0.14, -0.06),
      new THREE.Vector3(5.62, mainPipeY - 0.66, -0.3),
      new THREE.Vector3(5.32, 0.44, -0.78),
      new THREE.Vector3(4.82, 0.24, CREST_Z_MAX + 0.12),
      new THREE.Vector3(4.44, -0.58, frontSlopeZ(-0.58) + 0.14),
      new THREE.Vector3(3.98, -1.78, frontSlopeZ(-1.78) + 0.14),
      new THREE.Vector3(3.58, -2.78, frontSlopeZ(-2.78) + 0.14),
      new THREE.Vector3(3.42, floorY + 0.08, TOE_Z_MAX - 0.22),
      new THREE.Vector3(3.38, floorY - 0.45, TOE_Z_MAX - 0.58),
    ]);

    const outPipe = new THREE.Mesh(
      trackGeo(new THREE.TubeGeometry(outRunCurve, 84, 0.148, 24, false)),
      pipeRustMat
    );
    elbowGroup.add(outPipe);

    // Concrete collar where the outgoing line buries underground at the dike inner toe
    const toeEntryCollar = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.24, 0.28, 0.09, 20)),
      concreteMat
    );
    toeEntryCollar.position.set(3.41, floorY + 0.02, TOE_Z_MAX - 0.28);
    elbowGroup.add(toeEntryCollar);

    // Butt-weld seam collars along curved elbow & slope matching field close-up
    const weldT = [0.19, 0.28, 0.36, 0.45, 0.62, 0.78];
    weldT.forEach((t) => {
      const p = outRunCurve.getPointAt(t);
      const tan = outRunCurve.getTangentAt(t);
      const collar = new THREE.Mesh(
        trackGeo(new THREE.TorusGeometry(0.153, 0.012, 8, 24)),
        pipeRustDarkMat
      );
      collar.position.copy(p);
      collar.quaternion.setFromUnitVectors(_zVec, tan);
      elbowGroup.add(collar);
    });

    // Two thin rusty vertical rebar support rods wedged under crest U-bend right onto concrete curb
    const curbRebarT = [0.41, 0.46];
    curbRebarT.forEach((t) => {
      const p = outRunCurve.getPointAt(t);
      const baseY = p.z <= CREST_Z_MAX ? frontSlopeY(p.z) : 0;
      const rodH = Math.max(0.22, p.y - 0.12 - baseY);
      const rod = new THREE.Mesh(
        trackGeo(new THREE.CylinderGeometry(0.015, 0.015, rodH, 8)),
        rebarMat
      );
      rod.position.set(p.x, baseY + rodH / 2, p.z);
      elbowGroup.add(rod);
    });

    // Steel cradle support shoes anchoring the sloped drop flush onto the concrete talud
    const slopeSupportT = [0.64, 0.8];
    slopeSupportT.forEach((t) => {
      const p = outRunCurve.getPointAt(t);
      const groundY = Math.max(floorY, frontSlopeY(p.z));
      const propH = Math.max(0.16, p.y - 0.11 - groundY);
      const post = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(0.08, propH, 0.12)),
        pipeRustDarkMat
      );
      post.position.set(p.x, groundY + propH / 2, p.z);
      elbowGroup.add(post);
      const foot = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(0.22, 0.06, 0.24)),
        concreteMat
      );
      foot.position.set(p.x, groundY + 0.02, p.z);
      elbowGroup.add(foot);
    });
    registerComponent('elbow-dike-drop', elbowGroup);

    // 3.11 Professional Upright Vent/Sample Gate Valve (V-03) — straight vertical, forged threadolet & hex nipple, no tape
    const v03Group = new THREE.Group();
    const v03Boss = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.056, 0.068, 0.075, 18)),
      pipeRustDarkMat
    );
    v03Boss.rotation.x = Math.PI / 2;
    v03Boss.position.set(4.82, mainPipeY, 0.138);
    v03Group.add(v03Boss);

    // Machined hex union nipple connecting threadolet squarely into bronze valve body
    const v03Nipple = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.038, 0.038, 0.085, 6)),
      bronzeValveMat
    );
    v03Nipple.rotation.x = Math.PI / 2;
    v03Nipple.position.set(4.82, mainPipeY, 0.185);
    v03Group.add(v03Nipple);

    const v03 = buildSmallDrainValve(1.06, false);
    v03.position.set(4.82, mainPipeY + 0.02, 0.255);
    v03.rotation.set(0, 0, 0); // strictly straight upright: handwheel horizontal on top (+Y)
    v03Group.add(v03);

    // Clean machined brass hex safety plug collar on front outlet nozzle
    const v03PlugRim = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.036, 0.036, 0.028, 6)),
      bronzeValveMat
    );
    v03PlugRim.rotation.x = Math.PI / 2;
    v03PlugRim.position.set(4.82, mainPipeY - 0.002, 0.422);
    v03Group.add(v03PlugRim);
    registerComponent('valve-vent-yellow', v03Group);

    // 3.12 Underground Buried Pipeline Dashed Route Indicator on Dike Floor (toe entry -> tank riser)
    const buriedGroup = new THREE.Group();
    const buriedStart = new THREE.Vector3(3.41, floorY + 0.026, TOE_Z_MAX - 0.28);
    const buriedEnd = new THREE.Vector3(
      tankX + riserLocalX,
      floorY + 0.026,
      tankZ + inletLocalZ
    );
    const buriedDir = buriedEnd.clone().sub(buriedStart);
    const buriedLen = buriedDir.length();
    const buriedUnit = buriedDir.clone().normalize();
    const buriedYaw = Math.atan2(buriedUnit.x, buriedUnit.z);

    const dashRedMat = trackMat(
      new THREE.MeshBasicMaterial({
        color: '#b91c1c',
      })
    );
    const dashWhiteMat = trackMat(
      new THREE.MeshBasicMaterial({
        color: '#f8fafc',
      })
    );

    const dashLen = 0.56;
    const gapLen = 0.36;
    const stride = dashLen + gapLen;
    const dashRedGeo = trackGeo(new THREE.BoxGeometry(0.11, 0.012, dashLen));
    const dashBorderGeo = trackGeo(new THREE.BoxGeometry(0.17, 0.008, dashLen + 0.04));

    for (let dist = 0.42; dist < buriedLen - 0.38; dist += stride) {
      const segLen = Math.min(dashLen, buriedLen - 0.35 - dist);
      if (segLen < 0.18) break;
      const centerDist = dist + segLen / 2;
      const p = buriedStart.clone().addScaledVector(buriedUnit, centerDist);

      const border = new THREE.Mesh(dashBorderGeo, dashWhiteMat);
      border.position.set(p.x, floorY + 0.022, p.z);
      border.rotation.y = buriedYaw;
      border.scale.z = segLen / dashLen;
      buriedGroup.add(border);

      const dash = new THREE.Mesh(dashRedGeo, dashRedMat);
      dash.position.set(p.x, floorY + 0.028, p.z);
      dash.rotation.y = buriedYaw;
      dash.scale.z = segLen / dashLen;
      buriedGroup.add(dash);
    }

    // Small ground warning plates at start and end of buried corridor
    const markerPlateGeo = trackGeo(new THREE.BoxGeometry(0.28, 0.022, 0.28));
    [buriedStart.clone().addScaledVector(buriedUnit, 0.35), buriedEnd.clone().addScaledVector(buriedUnit, -0.35)].forEach(
      (mp) => {
        const plate = new THREE.Mesh(markerPlateGeo, dashWhiteMat);
        plate.position.set(mp.x, floorY + 0.018, mp.z);
        plate.rotation.y = buriedYaw;
        buriedGroup.add(plate);
        const dot = new THREE.Mesh(
          trackGeo(new THREE.CylinderGeometry(0.08, 0.08, 0.028, 16)),
          dashRedMat
        );
        dot.position.set(mp.x, floorY + 0.022, mp.z);
        buriedGroup.add(dot);
      }
    );

    // Crisp floor stencil label decal: "TUBERÍA ENTERRADA · SCI"
    const labelCanvas = document.createElement('canvas');
    labelCanvas.width = 512;
    labelCanvas.height = 128;
    const lCtx = labelCanvas.getContext('2d')!;
    lCtx.fillStyle = 'rgba(248,250,252,0.92)';
    lCtx.fillRect(4, 4, 504, 120);
    lCtx.strokeStyle = '#b91c1c';
    lCtx.lineWidth = 10;
    lCtx.setLineDash([28, 18]);
    lCtx.strokeRect(10, 10, 492, 108);
    lCtx.setLineDash([]);
    lCtx.font = 'bold 34px Arial, sans-serif';
    lCtx.fillStyle = '#991b1b';
    lCtx.textAlign = 'center';
    lCtx.textBaseline = 'middle';
    lCtx.fillText('TUBERÍA ENTERRADA', 256, 48);
    lCtx.font = 'bold 24px Arial, sans-serif';
    lCtx.fillStyle = '#1e293b';
    lCtx.fillText('RED CONTRAINCENDIOS · SCI', 256, 86);

    const buriedLabelTex = new THREE.CanvasTexture(labelCanvas);
    buriedLabelTex.colorSpace = THREE.SRGBColorSpace;
    buriedLabelTex.anisotropy = maxAniso;
    buriedLabelTex.needsUpdate = true;
    const buriedLabelMat = trackMat(
      new THREE.MeshBasicMaterial({
        map: buriedLabelTex,
        transparent: true,
        depthWrite: false,
      })
    );
    const buriedMid = buriedStart.clone().addScaledVector(buriedUnit, buriedLen * 0.5);
    const buriedLabel = new THREE.Mesh(
      trackGeo(new THREE.PlaneGeometry(2.4, 0.6)),
      buriedLabelMat
    );
    buriedLabel.rotation.x = -Math.PI / 2;
    buriedLabel.position.set(buriedMid.x + 1.45, floorY + 0.032, buriedMid.z);
    buriedGroup.add(buriedLabel);

    buriedGroup.userData.componentId = 'elbow-dike-drop';
    scene.add(buriedGroup);

    // === 3.13 COMPACT CURVED DIRT VEHICLE ACCESS RAMP (Clear of Left Dike Wall & Tank Ringwall) & TWO WAVING FLAGS ===
    const rampGroup = new THREE.Group();
    const rampW = 3.2; // Heavy tanker single-lane width
    const rampHalfW = rampW / 2;
    const rampCenterX = -18.8; // Centered 3.8 m inside left crest (-22.6) -> completely clear of left sloped dike wall!
    const rampXMin = rampCenterX - rampHalfW; // -20.4
    const rampXMax = rampCenterX + rampHalfW; // -17.2
    const rampZTop = CREST_Z_MAX; // -1.65 (meets front road apron seamlessly)

    // Procedural compacted dirt / granzon road texture (warm earth, pebbles, subtle tire ruts, dusty edges — no asphalt or paint!)
    const rampCanvas = document.createElement('canvas');
    rampCanvas.width = 512;
    rampCanvas.height = 512;
    const rCtx = rampCanvas.getContext('2d');
    if (rCtx) {
      rCtx.fillStyle = '#a58a66';
      rCtx.fillRect(0, 0, 512, 512);

      // Soft organic dry/damp earth blotches
      for (let i = 0; i < 65; i++) {
        const bx = Math.random() * 512;
        const by = Math.random() * 512;
        const br = 24 + Math.random() * 58;
        const isLight = Math.random() > 0.45;
        const bg = rCtx.createRadialGradient(bx, by, 2, bx, by, br);
        bg.addColorStop(0, isLight ? 'rgba(202,178,142,0.22)' : 'rgba(116,92,64,0.22)');
        bg.addColorStop(1, 'rgba(165,138,102,0)');
        rCtx.fillStyle = bg;
        rCtx.fillRect(bx - br, by - br, br * 2, br * 2);
      }

      // Subtle compacted twin wheel ruts (realistic earth tracks from tanker traffic)
      const trackGradL = rCtx.createLinearGradient(104, 0, 206, 0);
      trackGradL.addColorStop(0, 'rgba(104,80,52,0)');
      trackGradL.addColorStop(0.5, 'rgba(98,74,48,0.34)');
      trackGradL.addColorStop(1, 'rgba(104,80,52,0)');
      rCtx.fillStyle = trackGradL;
      rCtx.fillRect(104, 0, 102, 512);

      const trackGradR = rCtx.createLinearGradient(306, 0, 408, 0);
      trackGradR.addColorStop(0, 'rgba(104,80,52,0)');
      trackGradR.addColorStop(0.5, 'rgba(98,74,48,0.34)');
      trackGradR.addColorStop(1, 'rgba(104,80,52,0)');
      rCtx.fillStyle = trackGradR;
      rCtx.fillRect(306, 0, 102, 512);

      // Slightly lighter dusty center crown between wheel tracks
      const crownGrad = rCtx.createLinearGradient(206, 0, 306, 0);
      crownGrad.addColorStop(0, 'rgba(210,188,154,0)');
      crownGrad.addColorStop(0.5, 'rgba(210,188,154,0.20)');
      crownGrad.addColorStop(1, 'rgba(210,188,154,0)');
      rCtx.fillStyle = crownGrad;
      rCtx.fillRect(206, 0, 100, 512);

      // Subtle loose-dirt/slightly darker graded shoulders along both edges
      const edgeL = rCtx.createLinearGradient(0, 0, 56, 0);
      edgeL.addColorStop(0, 'rgba(110,88,60,0.42)');
      edgeL.addColorStop(1, 'rgba(110,88,60,0)');
      rCtx.fillStyle = edgeL;
      rCtx.fillRect(0, 0, 56, 512);

      const edgeR = rCtx.createLinearGradient(456, 0, 512, 0);
      edgeR.addColorStop(0, 'rgba(110,88,60,0)');
      edgeR.addColorStop(1, 'rgba(110,88,60,0.42)');
      rCtx.fillStyle = edgeR;
      rCtx.fillRect(456, 0, 56, 512);

      // Fine granzon, sand grit & scattered pebbles
      for (let i = 0; i < 9000; i++) {
        const px = Math.random() * 512;
        const py = Math.random() * 512;
        const tone = Math.random();
        if (tone < 0.35) {
          rCtx.fillStyle = `rgba(92,72,48,${0.25 + Math.random() * 0.25})`;
        } else if (tone < 0.72) {
          rCtx.fillStyle = `rgba(188,162,126,${0.24 + Math.random() * 0.25})`;
        } else {
          rCtx.fillStyle = `rgba(216,198,168,${0.22 + Math.random() * 0.22})`;
        }
        const sz = 1.2 + Math.random() * 2.8;
        rCtx.fillRect(px, py, sz, sz);
      }

      // Sparse small stones along the edges & center crown
      for (let i = 0; i < 260; i++) {
        const sx = Math.random() * 512;
        const sy = Math.random() * 512;
        const sr = 1.5 + Math.random() * 2.6;
        const sv = 132 + Math.floor(Math.random() * 55);
        rCtx.fillStyle = `rgba(${sv + 12},${sv},${sv - 18},0.65)`;
        rCtx.beginPath();
        rCtx.arc(sx, sy, sr, 0, Math.PI * 2);
        rCtx.fill();
      }
    }
    const rampTex = new THREE.CanvasTexture(rampCanvas);
    rampTex.colorSpace = THREE.SRGBColorSpace;
    rampTex.wrapS = THREE.ClampToEdgeWrapping;
    rampTex.wrapT = THREE.RepeatWrapping;
    rampTex.anisotropy = Math.min(8, maxAniso);
    const rampDeckMat = trackMat(
      new THREE.MeshStandardMaterial({
        map: rampTex,
        roughness: 0.96,
        metalness: 0.0,
      })
    );
    const rampEmbankMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: '#8c7354',
        roughness: 0.97,
        metalness: 0.0,
      })
    );

    // Exterior compacted dirt approach apron connecting service road (+Z) seamlessly to ramp mouth
    const apronLenZ = 3.9; // From z=+2.25 to z=-1.65
    const apronTex = rampTex.clone();
    apronTex.needsUpdate = true;
    apronTex.repeat.set(1, 0.9);
    const apronMat = trackMat(
      new THREE.MeshStandardMaterial({
        map: apronTex,
        roughness: 0.96,
        metalness: 0.0,
      })
    );
    const apronDeck = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(rampW, 0.08, apronLenZ)),
      apronMat
    );
    apronDeck.position.set(rampCenterX, -0.02, rampZTop + apronLenZ / 2);
    apronDeck.receiveShadow = true;
    rampGroup.add(apronDeck);

    // Slightly flared road-side shoulder triangles at z = +2.25 for realistic truck turning radius
    const flareShapeL = new THREE.Shape();
    flareShapeL.moveTo(0, 0);
    flareShapeL.lineTo(0, 1.35);
    flareShapeL.lineTo(-1.2, 0);
    flareShapeL.closePath();
    const flareGeoL = trackGeo(new THREE.ShapeGeometry(flareShapeL));
    flareGeoL.rotateX(-Math.PI / 2);
    const flareL = new THREE.Mesh(flareGeoL, rampEmbankMat);
    flareL.position.set(rampXMin, 0.015, rampZTop + apronLenZ - 0.02);
    flareL.receiveShadow = true;
    rampGroup.add(flareL);

    const flareShapeR = new THREE.Shape();
    flareShapeR.moveTo(0, 0);
    flareShapeR.lineTo(1.2, 0);
    flareShapeR.lineTo(0, 1.35);
    flareShapeR.closePath();
    const flareGeoR = trackGeo(new THREE.ShapeGeometry(flareShapeR));
    flareGeoR.rotateX(-Math.PI / 2);
    const flareR = new THREE.Mesh(flareGeoR, rampEmbankMat);
    flareR.position.set(rampXMax, 0.015, rampZTop + apronLenZ - 0.02);
    flareR.receiveShadow = true;
    rampGroup.add(flareR);

    // Compact curved dirt centerline: descends smoothly, makes a short curve RIGHT (+X) clear of left dike wall, front slope & Tank T23-01
    const rampCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-18.8,   0.02, -1.65),
      new THREE.Vector3(-18.72, -0.58, -3.15),
      new THREE.Vector3(-17.85, -1.68, -5.35),
      new THREE.Vector3(-16.15, -2.90, -7.05),
      new THREE.Vector3(-14.95, -3.17, -7.15),
    ]);

    const segs = 48;
    const totalLen = rampCurve.getLength();
    rampTex.repeat.set(1, Math.max(2, totalLen / 4.2));

    // Build continuous curved COMPACTED DIRT road surface (top deck) + solid earthen side embankments down to floorY
    const topPos: number[] = [];
    const topUv: number[] = [];
    const topIdx: number[] = [];
    const skirtPos: number[] = [];
    const skirtIdx: number[] = [];

    const upAxis = new THREE.Vector3(0, 1, 0);
    const pt = new THREE.Vector3();
    const tan = new THREE.Vector3();
    const rightVec = new THREE.Vector3();

    for (let i = 0; i <= segs; i++) {
      const t = i / segs;
      rampCurve.getPointAt(t, pt);
      rampCurve.getTangentAt(t, tan);
      // Horizontal right vector keeps road deck cross-section level (zero awkward banking/roll!)
      rightVec.crossVectors(tan, upAxis).normalize();

      const lx = pt.x - rightVec.x * rampHalfW;
      const ly = pt.y;
      const lz = pt.z - rightVec.z * rampHalfW;
      const rx = pt.x + rightVec.x * rampHalfW;
      const ry = pt.y;
      const rz = pt.z + rightVec.z * rampHalfW;

      topPos.push(lx, ly, lz, rx, ry, rz);
      topUv.push(0, t, 1, t);

      if (i < segs) {
        const a = i * 2;
        const b = a + 1;
        const c = a + 2;
        const d = a + 3;
        topIdx.push(a, b, c, b, d, c);
      }

      // Skirt vertices: outer-left (4 per ring: leftTop, leftBot, rightTop, rightBot) grounded down to floorY
      const dropY = floorY - 0.02;
      skirtPos.push(
        lx, ly, lz,
        lx - rightVec.x * 0.25, dropY, lz - rightVec.z * 0.25,
        rx, ry, rz,
        rx + rightVec.x * 0.25, dropY, rz + rightVec.z * 0.25
      );
      if (i < segs) {
        const s0 = i * 4;
        const s1 = s0 + 4;
        // Left (outer) side face (-X normal)
        skirtIdx.push(s0, s1 + 1, s0 + 1, s0, s1, s1 + 1);
        // Right (inner) side face (+X normal)
        skirtIdx.push(s0 + 2, s0 + 3, s1 + 3, s0 + 2, s1 + 3, s1 + 2);
      }
    }

    const curvedDeckGeo = new THREE.BufferGeometry();
    curvedDeckGeo.setAttribute('position', new THREE.Float32BufferAttribute(topPos, 3));
    curvedDeckGeo.setAttribute('uv', new THREE.Float32BufferAttribute(topUv, 2));
    curvedDeckGeo.setIndex(topIdx);
    curvedDeckGeo.computeVertexNormals();
    const curvedDeckMesh = new THREE.Mesh(trackGeo(curvedDeckGeo), rampDeckMat);
    curvedDeckMesh.receiveShadow = true;
    curvedDeckMesh.castShadow = true;
    rampGroup.add(curvedDeckMesh);

    const skirtGeo = new THREE.BufferGeometry();
    skirtGeo.setAttribute('position', new THREE.Float32BufferAttribute(skirtPos, 3));
    skirtGeo.setIndex(skirtIdx);
    skirtGeo.computeVertexNormals();
    const skirtMesh = new THREE.Mesh(trackGeo(skirtGeo), rampEmbankMat);
    skirtMesh.receiveShadow = true;
    skirtMesh.castShadow = true;
    rampGroup.add(skirtMesh);

    // Feathered dirt landing apron where curved ramp blends naturally into sandy tank floor
    const landingCanvas = document.createElement('canvas');
    landingCanvas.width = 256;
    landingCanvas.height = 256;
    const landCtx = landingCanvas.getContext('2d');
    if (landCtx) {
      const lGrad = landCtx.createRadialGradient(128, 128, 28, 128, 128, 126);
      lGrad.addColorStop(0, 'rgba(165,138,102,0.92)');
      lGrad.addColorStop(0.65, 'rgba(165,138,102,0.68)');
      lGrad.addColorStop(1, 'rgba(165,138,102,0)');
      landCtx.fillStyle = lGrad;
      landCtx.fillRect(0, 0, 256, 256);
    }
    const landingTex = new THREE.CanvasTexture(landingCanvas);
    landingTex.colorSpace = THREE.SRGBColorSpace;
    const landingMat = trackMat(
      new THREE.MeshStandardMaterial({
        map: landingTex,
        transparent: true,
        roughness: 0.97,
        metalness: 0.0,
        depthWrite: false,
      })
    );
    const endPt = rampCurve.getPointAt(1);
    const landingGeo = trackGeo(new THREE.CircleGeometry(rampHalfW + 0.55, 24));
    landingGeo.rotateX(-Math.PI / 2);
    const landingPad = new THREE.Mesh(landingGeo, landingMat);
    landingPad.position.set(endPt.x, floorY + 0.022, endPt.z);
    landingPad.receiveShadow = true;
    rampGroup.add(landingPad);

    // Industrial safety bollards with reflective yellow bands framing driveway entrance & outer curve edge only
    const bollardSteelMat = trackMat(
      new THREE.MeshStandardMaterial({ color: '#d97706', roughness: 0.42, metalness: 0.52 })
    );
    const bollardBandMat = trackMat(
      new THREE.MeshStandardMaterial({ color: '#fef08a', roughness: 0.32, metalness: 0.25 })
    );
    const bollardBodyGeo = trackGeo(new THREE.CylinderGeometry(0.068, 0.072, 0.88, 12));
    const bollardCapGeo = trackGeo(new THREE.SphereGeometry(0.068, 12, 8));
    const bollardBandGeo = trackGeo(new THREE.CylinderGeometry(0.074, 0.074, 0.14, 12));
    const addBollard = (bx: number, by: number, bz: number) => {
      const b = new THREE.Group();
      const post = new THREE.Mesh(bollardBodyGeo, bollardSteelMat);
      post.position.y = 0.44;
      post.castShadow = true;
      b.add(post);
      const cap = new THREE.Mesh(bollardCapGeo, bollardSteelMat);
      cap.position.y = 0.88;
      b.add(cap);
      const band = new THREE.Mesh(bollardBandGeo, bollardBandMat);
      band.position.y = 0.68;
      b.add(band);
      b.position.set(bx, by, bz);
      rampGroup.add(b);
    };
    // Entrance bollards framing the driveway mouth at the road junction
    addBollard(rampXMin - 0.12, 0, rampZTop + 3.5);
    addBollard(rampXMax + 0.12, 0, rampZTop + 3.5);
    // Guide bollards along outer-left edge of curve only (inner/right side completely open!)
    for (const t of [0.22, 0.44, 0.66]) {
      rampCurve.getPointAt(t, pt);
      rampCurve.getTangentAt(t, tan);
      rightVec.crossVectors(tan, upAxis).normalize();
      addBollard(
        pt.x - rightVec.x * (rampHalfW - 0.08),
        pt.y,
        pt.z - rightVec.z * (rampHalfW - 0.08)
      );
    }

    // --- Two Elegant Architectural Flagpoles & Animated Waving Flags ---
    interface WavingFlagHandle {
      geo: THREE.PlaneGeometry;
      basePositions: Float32Array;
      width: number;
      phase: number;
      amp: number;
    }
    const wavingFlags: WavingFlagHandle[] = [];

    // Procedural Venezuelan Flag Texture (authentic yellow / blue / red + 8-star upward arc)
    const venCanvas = document.createElement('canvas');
    venCanvas.width = 768;
    venCanvas.height = 490;
    const vCtx = venCanvas.getContext('2d');
    if (vCtx) {
      const h3 = venCanvas.height / 3;
      vCtx.fillStyle = '#F7C600';
      vCtx.fillRect(0, 0, 768, h3);
      vCtx.fillStyle = '#00338D';
      vCtx.fillRect(0, h3, 768, h3);
      vCtx.fillStyle = '#CE1126';
      vCtx.fillRect(0, h3 * 2, 768, venCanvas.height - h3 * 2);

      // Subtle woven fabric grain so it reads like real stitched nylon/polyester cloth
      vCtx.fillStyle = 'rgba(255,255,255,0.035)';
      for (let gx = 0; gx < 768; gx += 4) vCtx.fillRect(gx, 0, 1, 490);
      vCtx.fillStyle = 'rgba(0,0,0,0.035)';
      for (let gy = 0; gy < 490; gy += 4) vCtx.fillRect(0, gy, 768, 1);

      // 8 crisp white 5-pointed stars in official upward arc centered in blue stripe
      const drawStar = (cx: number, cy: number, outerR: number, innerR: number, rotOffset: number) => {
        vCtx.save();
        vCtx.translate(cx, cy);
        vCtx.rotate(rotOffset);
        vCtx.beginPath();
        for (let s = 0; s < 10; s++) {
          const r = s % 2 === 0 ? outerR : innerR;
          const a = (s * Math.PI) / 5 - Math.PI / 2;
          const sx = Math.cos(a) * r;
          const sy = Math.sin(a) * r;
          if (s === 0) vCtx.moveTo(sx, sy);
          else vCtx.lineTo(sx, sy);
        }
        vCtx.closePath();
        vCtx.fillStyle = '#ffffff';
        vCtx.fill();
        vCtx.restore();
      };
      const arcCx = 384;
      const arcCy = h3 * 1.98;
      const arcR = 112;
      for (let i = 0; i < 8; i++) {
        // Symmetric arc spanning -150 deg to -30 deg
        const ang = ((-150 + (i * 120) / 7) * Math.PI) / 180;
        const sx = arcCx + Math.cos(ang) * arcR;
        const sy = arcCy + Math.sin(ang) * arcR;
        drawStar(sx, sy, 20, 8, ang + Math.PI / 2);
      }

      // Reinforced stitched hoist canvas edge on left (pole side)
      vCtx.fillStyle = 'rgba(248,250,252,0.88)';
      vCtx.fillRect(0, 0, 16, 490);
      vCtx.fillStyle = '#64748b';
      for (const gy of [28, 245, 462]) {
        vCtx.beginPath();
        vCtx.arc(8, gy, 4.5, 0, Math.PI * 2);
        vCtx.fill();
      }
    }
    const venFlagTex = new THREE.CanvasTexture(venCanvas);
    venFlagTex.colorSpace = THREE.SRGBColorSpace;
    venFlagTex.anisotropy = Math.min(8, maxAniso);

    // Company Logo Flag Texture (Inversora La Experta B.G., C.A. — high-res 1536x980 canvas using crisp official_logo_hd.png)
    const compCanvas = document.createElement('canvas');
    compCanvas.width = 1536;
    compCanvas.height = 980;
    const cCtx = compCanvas.getContext('2d');
    const paintCompanyFlagBase = (logoImg?: HTMLImageElement) => {
      if (!cCtx) return;
      cCtx.imageSmoothingEnabled = true;
      cCtx.imageSmoothingQuality = 'high';

      // Bright crisp pure white satin background for maximum logo contrast
      cCtx.fillStyle = '#ffffff';
      cCtx.fillRect(0, 0, 1536, 980);

      // Symmetric ceremonial double crimson & slate border (looks balanced from both front and back!)
      cCtx.strokeStyle = '#991b1b';
      cCtx.lineWidth = 24;
      cCtx.strokeRect(30, 28, 1476, 924);
      cCtx.strokeStyle = '#1e293b';
      cCtx.lineWidth = 5;
      cCtx.strokeRect(58, 56, 1420, 868);

      if (logoImg && logoImg.complete && logoImg.naturalWidth > 0) {
        const aspect = logoImg.naturalWidth / logoImg.naturalHeight;
        // Generous inner safe area so 100% of logo, antenna tips, company name & RIF stay uncropped and sharp
        const maxW = 1240;
        const maxH = 770;
        let dw = maxW;
        let dh = dw / aspect;
        if (dh > maxH) {
          dh = maxH;
          dw = dh * aspect;
        }
        const dx = (1536 - dw) / 2;
        const dy = (980 - dh) / 2;
        cCtx.save();
        cCtx.globalCompositeOperation = 'multiply';
        cCtx.drawImage(logoImg, dx, dy, dw, dh);
        cCtx.restore();
      } else {
        // Crisp pre-load typographic emblem while HD logo PNG loads
        cCtx.fillStyle = '#991b1b';
        cCtx.font = 'bold 80px Arial, sans-serif';
        cCtx.textAlign = 'center';
        cCtx.fillText('INVERSORA LA EXPERTA B.G, C.A', 768, 470);
        cCtx.font = 'bold 58px Arial, sans-serif';
        cCtx.fillText('RIF J-410856882', 768, 570);
      }
    };
    paintCompanyFlagBase();
    const companyFlagTex = new THREE.CanvasTexture(compCanvas);
    companyFlagTex.colorSpace = THREE.SRGBColorSpace;
    companyFlagTex.generateMipmaps = true;
    companyFlagTex.minFilter = THREE.LinearMipmapLinearFilter;
    companyFlagTex.magFilter = THREE.LinearFilter;
    companyFlagTex.anisotropy = Math.min(16, maxAniso);

    // Load crisp high-resolution PNG company logo (677x462, zero JPEG compression blur!)
    const logoLoaderImg = new Image();
    logoLoaderImg.crossOrigin = 'anonymous';
    logoLoaderImg.onload = () => {
      if (disposed) return;
      paintCompanyFlagBase(logoLoaderImg);
      companyFlagTex.needsUpdate = true;
      triggerRenderRef.current?.();
    };
    logoLoaderImg.src = withBaseUrl('assets/aistudio/official_logo_hd.png');

    // Shared elegant metallic flagpole materials
    const poleMetalMat = trackMat(
      new THREE.MeshStandardMaterial({ color: '#dde3ea', roughness: 0.24, metalness: 0.88 })
    );
    const poleGoldMat = trackMat(
      new THREE.MeshStandardMaterial({ color: '#eab308', roughness: 0.22, metalness: 0.92 })
    );
    const poleRopeMat = trackMat(
      new THREE.MeshStandardMaterial({ color: '#f1f5f9', roughness: 0.9, metalness: 0.0 })
    );
    const polePlateMat = trackMat(
      new THREE.MeshStandardMaterial({ color: '#475569', roughness: 0.44, metalness: 0.72 })
    );

    const buildFlagpole = (
      x: number,
      y: number,
      z: number,
      flagTex: THREE.CanvasTexture,
      phase: number,
      yawOffset: number,
      opts?: { unmirroredBack?: boolean; waveAmp?: number; flagW?: number; flagH?: number }
    ) => {
      const fp = new THREE.Group();
      fp.position.set(x, y, z);

      // Chamfered octagonal concrete pedestal plinth
      const plinth = new THREE.Mesh(
        trackGeo(new THREE.CylinderGeometry(0.36, 0.46, 0.42, 8)),
        concreteMat
      );
      plinth.position.y = 0.21;
      plinth.castShadow = true;
      plinth.receiveShadow = true;
      fp.add(plinth);

      // Pedestal chamfer cap collar
      const plinthCap = new THREE.Mesh(
        trackGeo(new THREE.CylinderGeometry(0.30, 0.36, 0.08, 8)),
        concreteMat
      );
      plinthCap.position.y = 0.45;
      plinthCap.receiveShadow = true;
      fp.add(plinthCap);

      // Heavy steel anchor baseplate + 6 stainless bolts
      const basePlate = new THREE.Mesh(
        trackGeo(new THREE.CylinderGeometry(0.22, 0.24, 0.04, 16)),
        polePlateMat
      );
      basePlate.position.y = 0.51;
      fp.add(basePlate);
      const boltGeo = trackGeo(new THREE.CylinderGeometry(0.016, 0.016, 0.045, 6));
      for (let b = 0; b < 6; b++) {
        const ba = (b * Math.PI * 2) / 6;
        const bolt = new THREE.Mesh(boltGeo, poleMetalMat);
        bolt.position.set(Math.cos(ba) * 0.175, 0.54, Math.sin(ba) * 0.175);
        fp.add(bolt);
      }

      // Elegant decorative collar skirt at base of shaft
      const collar = new THREE.Mesh(
        trackGeo(new THREE.CylinderGeometry(0.088, 0.135, 0.22, 16)),
        poleMetalMat
      );
      collar.position.y = 0.62;
      collar.castShadow = true;
      fp.add(collar);

      // Tall tapered brushed aluminum shaft (7.2 m total height)
      const poleH = 7.2;
      const shaft = new THREE.Mesh(
        trackGeo(new THREE.CylinderGeometry(0.036, 0.072, poleH, 16)),
        poleMetalMat
      );
      shaft.position.y = 0.52 + poleH / 2;
      shaft.castShadow = true;
      fp.add(shaft);

      // Gold decorative neck rings + gleaming sphere finial at summit
      const neckRing = new THREE.Mesh(
        trackGeo(new THREE.TorusGeometry(0.046, 0.012, 8, 18)),
        poleGoldMat
      );
      neckRing.rotation.x = Math.PI / 2;
      neckRing.position.y = 0.52 + poleH - 0.05;
      fp.add(neckRing);

      const finial = new THREE.Mesh(
        trackGeo(new THREE.SphereGeometry(0.125, 18, 14)),
        poleGoldMat
      );
      finial.position.y = 0.52 + poleH + 0.11;
      finial.castShadow = true;
      fp.add(finial);

      // Taut external halyard rope + tie-off cleat
      const rope = new THREE.Mesh(
        trackGeo(new THREE.CylinderGeometry(0.008, 0.008, poleH - 0.9, 6)),
        poleRopeMat
      );
      rope.position.set(0.075, 0.52 + poleH / 2 - 0.35, 0);
      fp.add(rope);
      const cleat = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(0.025, 0.18, 0.045)),
        polePlateMat
      );
      cleat.position.set(0.088, 1.55, 0);
      fp.add(cleat);

      // Animated cloth flag pinned cleanly along hoist edge (x = 0)
      const flagW = opts?.flagW ?? 2.9;
      const flagH = opts?.flagH ?? 1.85;
      const flagGeo = trackGeo(new THREE.PlaneGeometry(flagW, flagH, 28, 16));
      flagGeo.translate(flagW / 2, 0, 0);
      const basePositions = new Float32Array(
        (flagGeo.getAttribute('position') as THREE.BufferAttribute).array
      );

      const useUnmirroredBack = Boolean(opts?.unmirroredBack);
      const flagMat = trackMat(
        new THREE.MeshStandardMaterial({
          map: flagTex,
          side: useUnmirroredBack ? THREE.FrontSide : THREE.DoubleSide,
          roughness: useUnmirroredBack ? 0.84 : 0.78,
          metalness: 0.01,
        })
      );
      const flagMesh = new THREE.Mesh(flagGeo, flagMat);
      flagMesh.position.set(0.045, 0.52 + poleH - flagH / 2 - 0.12, 0);
      flagMesh.rotation.y = yawOffset;
      flagMesh.castShadow = true;
      fp.add(flagMesh);

      // True unmirrored reverse face sharing exact position/normal attributes so text reads left-to-right from behind!
      if (useUnmirroredBack) {
        const backGeo = trackGeo(new THREE.PlaneGeometry(flagW, flagH, 28, 16));
        const backUv = backGeo.getAttribute('uv') as THREE.BufferAttribute;
        for (let ui = 0; ui < backUv.count; ui++) {
          backUv.setX(ui, 1 - backUv.getX(ui));
        }
        backUv.needsUpdate = true;
        backGeo.setAttribute('position', flagGeo.getAttribute('position'));
        backGeo.setAttribute('normal', flagGeo.getAttribute('normal'));
        const backMat = trackMat(
          new THREE.MeshStandardMaterial({
            map: flagTex,
            side: THREE.BackSide,
            roughness: 0.84,
            metalness: 0.01,
          })
        );
        const backMesh = new THREE.Mesh(backGeo, backMat);
        backMesh.position.copy(flagMesh.position);
        backMesh.rotation.copy(flagMesh.rotation);
        backMesh.castShadow = false;
        fp.add(backMesh);
      }

      wavingFlags.push({
        geo: flagGeo,
        basePositions,
        width: flagW,
        phase,
        amp: opts?.waveAmp ?? 0.24,
      });

      rampGroup.add(fp);
    };

    // Flag 1: Bandera de Venezuela (left edge of vehicle ramp entrance)
    buildFlagpole(rampXMin - 0.85, 0, rampZTop + 0.82, venFlagTex, 0.0, 0.14);
    // Flag 2: Bandera Corporativa Inversora La Experta B.G., C.A. (crisp unmirrored two-sided, gentle readable breeze)
    buildFlagpole(rampXMax + 0.92, 0, rampZTop + 0.82, companyFlagTex, 1.9, 0.10, {
      unmirroredBack: true,
      waveAmp: 0.085,
      flagW: 3.1,
      flagH: 1.98,
    });

    scene.add(rampGroup);

    // === 4. OPTIONAL HYDRAULIC FLOW ARROWS (default OFF for pure realism) ===
    const flowGroup = new THREE.Group();
    const inletCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(inletX, 0.05, 0),
      new THREE.Vector3(inletX, mainPipeY, 0),
      new THREE.Vector3(leftHeaderX, mainPipeY, 0),
    ]);
    const upperCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(leftHeaderX, mainPipeY, 0),
      new THREE.Vector3(leftHeaderX, upperBranchY, 0),
      new THREE.Vector3(rightHeaderX, upperBranchY, 0),
      new THREE.Vector3(rightHeaderX, mainPipeY, 0),
    ]);
    const lowerCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(leftHeaderX, mainPipeY, 0),
      new THREE.Vector3(leftHeaderX, lowerBranchY, 0),
      new THREE.Vector3(rightHeaderX, lowerBranchY, 0),
      new THREE.Vector3(rightHeaderX, mainPipeY, 0),
    ]);

    const arrowGeo = trackGeo(new THREE.ConeGeometry(0.055, 0.16, 10));
    arrowGeo.rotateX(Math.PI / 2);

    const flowMeshes: Array<{
      mesh: THREE.Mesh;
      curve: THREE.CatmullRomCurve3;
      offset: number;
      speed: number;
    }> = [];

    const spawnArrows = (curve: THREE.CatmullRomCurve3, count: number, speed: number) => {
      for (let i = 0; i < count; i++) {
        const m = new THREE.Mesh(arrowGeo, flowMat);
        flowGroup.add(m);
        flowMeshes.push({ mesh: m, curve, offset: i / count, speed });
      }
    };

    const tankInletFlowCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(tankX + riserLocalX, floorY + 0.04, tankZ + inletLocalZ),
      new THREE.Vector3(tankX + riserLocalX, floorY + inletLocalY, tankZ + inletLocalZ),
      new THREE.Vector3(tankX + shellLocalX + 0.06, floorY + inletLocalY, tankZ + inletLocalZ),
    ]);

    spawnArrows(inletCurve, 5, 0.34);
    spawnArrows(upperCurve, 5, 0.32);
    spawnArrows(lowerCurve, 5, 0.32);
    spawnArrows(outRunCurve, 9, 0.22);
    spawnArrows(tankInletFlowCurve, 3, 0.45);
    flowGroup.visible = showFlowRef.current;
    scene.add(flowGroup);

    // Pre-warm shaders on GPU devices
    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    // === Direct Raycasting & Touch Tap Detection (NO floating dots covering the model!) ===
    const raycaster = new THREE.Raycaster();
    raycaster.layers.set(1);
    const pointerNdc = new THREE.Vector2();
    let pointerDownPos = { x: 0, y: 0 };

    const onPointerDown = (e: PointerEvent) => {
      pointerDownPos = { x: e.clientX, y: e.clientY };
    };

    const onPointerUp = (e: PointerEvent) => {
      const dx = e.clientX - pointerDownPos.x;
      const dy = e.clientY - pointerDownPos.y;
      if (dx * dx + dy * dy > 36) return; // drag/orbit, not tap

      const rect = renderer.domElement.getBoundingClientRect();
      pointerNdc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointerNdc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;

      raycaster.setFromCamera(pointerNdc, camera);
      const hits = raycaster.intersectObjects(clickableMeshes, false);
      if (hits.length > 0) {
        const id = hits[0].object.userData.componentId as string | undefined;
        if (id) {
          const found = FIRE_PIPING_COMPONENTS.find((c) => c.id === id) ?? null;
          selectedIdRef.current = id;
          setSelectedSpec(found);
          onSelectRef.current?.(found);
          updateHighlightRef.current?.(id);
          requestRender();
        }
      } else {
        selectedIdRef.current = null;
        setSelectedSpec(null);
        onSelectRef.current?.(null);
        updateHighlightRef.current?.(null);
        requestRender();
      }
    };

    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('pointerup', onPointerUp);

    const updateHighlight = (id: string | null) => {
      if (!id) {
        highlightRing.visible = false;
        return;
      }
      const spec = FIRE_PIPING_COMPONENTS.find((c) => c.id === id);
      if (!spec) {
        highlightRing.visible = false;
        return;
      }
      highlightRing.position.set(
        spec.worldPos[0],
        spec.worldPos[1],
        spec.worldPos[2]
      );
      highlightRing.scale.setScalar(id === 'tank-t2301' ? 12 : 1.0);
      highlightRing.visible = true;
    };
    updateHighlightRef.current = updateHighlight;

    const updateXray = (enabled: boolean) => {
      xrayTargets.forEach((mat) => {
        mat.transparent = enabled;
        mat.opacity = enabled ? 0.34 : 1.0;
        mat.depthWrite = !enabled;
        mat.needsUpdate = true;
      });
    };
    updateXrayRef.current = updateXray;

    const updateFlowVis = (enabled: boolean) => {
      flowGroup.visible = enabled;
    };
    updateFlowVisRef.current = updateFlowVis;

    // === Smooth Damped Camera Preset Transition ===
    let camTransition: {
      pos: THREE.Vector3;
      target: THREE.Vector3;
    } | null = null;

    controls.addEventListener('start', () => {
      camTransition = null;
    });

    flyToPresetRef.current = (presetId: string) => {
      const p = CAMERA_PRESETS.find((x) => x.id === presetId);
      if (!p) return;
      setActivePreset(presetId);
      camTransition = {
        pos: new THREE.Vector3(...p.position),
        target: new THREE.Vector3(...p.target),
      };
      requestRender();
    };

    // === Coalesced Render Loop with Software-WebGL Pacing ===
    let frameId = 0;
    let disposed = false;
    let lastTime = performance.now();
    let flowClock = 0;
    let flagClock = 0;
    let renderBusy = false;
    let renderDirty = false;

    const afterDraw = (cb: () => void) => {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync ? gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0) : null;
      gl.flush();
      const poll = () => {
        if (disposed) return;
        const state =
          sync && gl.getSyncParameter
            ? gl.getSyncParameter(sync, gl.SYNC_STATUS)
            : gl.SIGNALED;
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 6);
        } else {
          if (sync && gl.deleteSync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 6);
    };

    const stepFrame = () => {
      if (disposed) return;
      renderDirty = false;
      const now = performance.now();
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;

      if (camTransition) {
        camera.position.x = THREE.MathUtils.damp(
          camera.position.x,
          camTransition.pos.x,
          5.5,
          dt
        );
        camera.position.y = THREE.MathUtils.damp(
          camera.position.y,
          camTransition.pos.y,
          5.5,
          dt
        );
        camera.position.z = THREE.MathUtils.damp(
          camera.position.z,
          camTransition.pos.z,
          5.5,
          dt
        );
        controls.target.x = THREE.MathUtils.damp(
          controls.target.x,
          camTransition.target.x,
          5.5,
          dt
        );
        controls.target.y = THREE.MathUtils.damp(
          controls.target.y,
          camTransition.target.y,
          5.5,
          dt
        );
        controls.target.z = THREE.MathUtils.damp(
          controls.target.z,
          camTransition.target.z,
          5.5,
          dt
        );
        if (
          camera.position.distanceTo(camTransition.pos) < 0.04 &&
          controls.target.distanceTo(camTransition.target) < 0.04
        ) {
          camTransition = null;
        }
      }

      if (showFlowRef.current) {
        flowClock += dt;
        flowMeshes.forEach((fm) => {
          const t = (fm.offset + flowClock * fm.speed) % 1;
          fm.curve.getPointAt(t, _tmpVec);
          fm.curve.getTangentAt(t, _tmpVec2);
          fm.mesh.position.copy(_tmpVec);
          _tmpVec2.add(_tmpVec);
          fm.mesh.lookAt(_tmpVec2);
        });
      }

      // Continuous smooth breeze animation for both waving flags (zero GC)
      flagClock += dt;
      const gust = 0.82 + 0.24 * Math.sin(flagClock * 0.85);
      for (let f = 0; f < wavingFlags.length; f++) {
        const wf = wavingFlags[f];
        const attr = wf.geo.getAttribute('position') as THREE.BufferAttribute;
        const arr = attr.array as Float32Array;
        const base = wf.basePositions;
        for (let i = 0; i < arr.length; i += 3) {
          const bx = base[i];
          const by = base[i + 1];
          const u = bx / wf.width; // 0 at pole hoist, 1 at flying edge
          const pin = Math.pow(u, 1.18);
          const wave1 = Math.sin(u * 5.6 - flagClock * 3.8 + wf.phase + by * 0.55);
          const wave2 = Math.sin(u * 10.4 - flagClock * 6.2 + wf.phase * 1.7 - by * 1.1);
          arr[i] = bx - Math.abs(wave1) * 0.045 * pin;
          arr[i + 1] = by + wave2 * 0.028 * pin;
          arr[i + 2] = (wave1 * wf.amp + wave2 * wf.amp * 0.28) * pin * gust;
        }
        attr.needsUpdate = true;
        wf.geo.computeVertexNormals();
      }

      if (highlightRing.visible) {
        highlightRing.quaternion.copy(camera.quaternion);
      }

      controls.update();
      renderer.render(scene, camera);

      const keepRunning = wavingFlags.length > 0 || showFlowRef.current || Boolean(camTransition);
      const done = () => {
        renderBusy = false;
        if (disposed) return;
        if (renderDirty || keepRunning) {
          requestRender();
        }
      };

      if (isSoftwareGl) afterDraw(done);
      else done();
    };

    const requestRender = () => {
      if (disposed) return;
      if (renderBusy) {
        renderDirty = true;
        return;
      }
      renderBusy = true;
      frameId = requestAnimationFrame(stepFrame);
    };
    triggerRenderRef.current = requestRender;

    controls.addEventListener('change', requestRender);

    const ro = new ResizeObserver((entries) => {
      const rect = entries[0]?.contentRect;
      if (!rect || rect.width < 10 || rect.height < 10) return;
      camera.aspect = rect.width / rect.height;
      camera.updateProjectionMatrix();
      renderer.setSize(rect.width, rect.height);
      requestRender();
    });
    ro.observe(mount);

    updateXray(xrayModeRef.current);
    updateFlowVis(showFlowRef.current);
    requestRender();

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      window.clearTimeout(frameId);
      ro.disconnect();
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointerup', onPointerUp);
      controls.dispose();
      envTex.dispose();
      buriedLabelTex.dispose();
      rampTex.dispose();
      apronTex.dispose();
      landingTex.dispose();
      venFlagTex.dispose();
      companyFlagTex.dispose();
      tex.disposeAll();
      allGeometries.forEach((g) => g.dispose());
      allMaterials.forEach((m) => m.dispose());
      renderer.dispose();
      if (renderer.domElement.parentNode === mount) {
        mount.removeChild(renderer.domElement);
      }
      rendererRef.current = null;
      sceneRef.current = null;
      cameraRef.current = null;
      controlsRef.current = null;
      triggerRenderRef.current = null;
    };
  }, []);

  const handleToggleFullscreen = () => {
    const el = containerRef.current;
    if (!el) return;
    if (!document.fullscreenElement) {
      void el.requestFullscreen?.().catch(() => {});
    } else {
      void document.exitFullscreen?.().catch(() => {});
    }
  };

  if (webglError) {
    return (
      <div className="rounded-xl border border-amber-200 bg-amber-50 p-6 text-center text-sm text-amber-900">
        {webglError}
      </div>
    );
  }

  const clearSelection = () => {
    setSelectedSpec(null);
    selectedIdRef.current = null;
    onSelectRef.current?.(null);
    updateHighlightRef.current?.(null);
    triggerRenderRef.current?.();
  };

  const specCardContent = selectedSpec ? (
    <div>
      <div className="mb-1.5 flex items-start justify-between gap-2">
        <div>
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-xs font-extrabold text-slate-900">
              {selectedSpec.tag}
            </span>
            <span
              className={`rounded border px-1.5 py-0.5 text-[10px] font-semibold ${SEVERITY_META[selectedSpec.severity].badgeClass}`}
            >
              {SEVERITY_META[selectedSpec.severity].label}
            </span>
          </div>
          <p className="mt-0.5 text-sm font-bold text-slate-900">
            {selectedSpec.name}
          </p>
        </div>
        <button
          type="button"
          onClick={clearSelection}
          aria-label="Cerrar especificaciones"
          className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-slate-100 text-slate-700 hover:bg-slate-200 hover:text-slate-900"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
      <div className="grid grid-cols-2 gap-x-3 gap-y-1 border-y border-slate-200 py-2 text-[11px]">
        <div>
          <span className="font-semibold text-slate-500">Tipo: </span>
          <span className="text-slate-800">
            {CATEGORY_LABELS[selectedSpec.category]}
          </span>
        </div>
        <div>
          <span className="font-semibold text-slate-500">Ø / Dim. Ref.: </span>
          <span className="text-slate-800">{selectedSpec.nominalSizeRef}</span>
        </div>
        <div className="col-span-2">
          <span className="font-semibold text-slate-500">Material / Marca: </span>
          <span className="text-slate-800">
            {selectedSpec.material} · {selectedSpec.brandOrStamp}
          </span>
        </div>
        <div className="col-span-2">
          <span className="font-semibold text-slate-500">Norma: </span>
          <span className="text-slate-800">{selectedSpec.normRef}</span>
        </div>
      </div>
      <p className="mt-2 text-[11px] leading-snug text-slate-700">
        <strong className="text-slate-900">Condición observada: </strong>
        {selectedSpec.observedCondition}
      </p>
      <p className="mt-1 text-[11px] leading-snug text-slate-700">
        <strong className="text-red-700">Acción recomendada: </strong>
        {selectedSpec.recommendedAction}
      </p>
    </div>
  ) : null;

  return (
    <div className="space-y-2.5">
      <div
        ref={containerRef}
        className={`relative w-full overflow-hidden rounded-xl border border-slate-300 bg-[#a8c4e0] select-none ${
          isFullscreen
            ? 'h-screen rounded-none'
            : 'h-[54vh] min-h-[340px] sm:h-[60vh] sm:min-h-[420px] max-h-[700px]'
        } ${className}`}
      >
        {/* Dedicated WebGL Mount Container (100% unobstructed by dots or overlays) */}
        <div ref={mountRef} className="h-full w-full" />

        {/* Top-Left Dismissible Minimal Title Badge */}
        {showHeaderBadge && (
          <div className="absolute top-2 left-2 z-10 flex max-w-[78%] items-start gap-2 rounded-lg border border-slate-300 bg-white/95 px-2.5 py-1 shadow-sm sm:top-3 sm:left-3 sm:px-3 sm:py-1.5">
            <div>
              <p className="text-[9px] font-bold tracking-wider text-red-700 uppercase sm:text-[10px]">
                Modelo 3D · T23-01
              </p>
              <p className="text-[11px] font-semibold text-slate-900 sm:text-xs">
                Sistema Contraincendios
              </p>
              <p className="hidden text-[10px] text-slate-600 sm:block">
                Arrastre para rotar · Pellizque para zoom · Toque una pieza para ver su detalle
              </p>
            </div>
            <button
              type="button"
              aria-label="Cerrar título"
              onClick={() => setShowHeaderBadge(false)}
              className="mt-0.5 rounded p-0.5 text-slate-500 hover:bg-slate-200 hover:text-slate-900"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        {/* Top-Right Fullscreen Button */}
        <div className="absolute top-2 right-2 z-10 flex items-center gap-1.5 sm:top-3 sm:right-3">
          <button
            type="button"
            onClick={handleToggleFullscreen}
            title={isFullscreen ? 'Salir de pantalla completa' : 'Pantalla completa'}
            className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-300 bg-white/95 text-slate-800 shadow-sm hover:bg-slate-100"
          >
            {isFullscreen ? (
              <Minimize2 className="h-4 w-4" />
            ) : (
              <Maximize2 className="h-4 w-4" />
            )}
          </button>
        </div>

        {/* Floating spec card only in fullscreen mode */}
        {isFullscreen && selectedSpec && (
          <div className="absolute right-3 bottom-20 left-3 z-20 mx-auto max-h-[42vh] max-w-md overflow-y-auto rounded-xl border border-slate-300 bg-white p-3.5 shadow-xl sm:right-auto sm:left-3">
            {specCardContent}
          </div>
        )}

        {/* Unified Collapsible Bottom Control Dock */}
        <div className="absolute right-2 bottom-2 left-2 z-20 flex flex-col items-center">
          <button
            type="button"
            onClick={() => setDockCollapsed((v) => !v)}
            className="mb-1 inline-flex items-center gap-1 rounded-full border border-slate-300 bg-white/95 px-3 py-1 text-[10px] font-bold text-slate-800 shadow-sm hover:bg-slate-100"
          >
            {dockCollapsed ? (
              <>
                <ChevronUp className="h-3.5 w-3.5" /> Mostrar controles
              </>
            ) : (
              <>
                <ChevronDown className="h-3.5 w-3.5" /> Cerrar controles
              </>
            )}
          </button>

          {!dockCollapsed && (
            <div className="w-full max-w-[960px] rounded-xl border border-slate-300 bg-white/96 p-1.5 shadow-lg sm:p-2">
              <div className="flex flex-nowrap items-center justify-between gap-2 overflow-x-auto pb-0.5 sm:flex-wrap sm:overflow-visible sm:pb-0">
                {/* Camera Presets */}
                <div className="flex shrink-0 items-center gap-1">
                  <span className="mr-0.5 hidden items-center gap-1 text-[10px] font-bold text-slate-500 uppercase sm:inline-flex">
                    <Camera className="h-3 w-3" /> Vistas:
                  </span>
                  {CAMERA_PRESETS.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => flyToPresetRef.current?.(p.id)}
                      className={`shrink-0 whitespace-nowrap rounded-md border px-2 py-1 text-[10px] font-semibold transition-colors sm:text-[11px] ${
                        activePreset === p.id
                          ? 'border-slate-900 bg-slate-900 text-white'
                          : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                      }`}
                    >
                      {p.label}
                    </button>
                  ))}
                </div>

                {/* Layer Toggles */}
                <div className="flex shrink-0 items-center gap-1">
                  <button
                    type="button"
                    onClick={() => setShowFlow((v) => !v)}
                    className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 text-[11px] font-semibold ${
                      showFlow
                        ? 'border-sky-600 bg-sky-50 text-sky-800'
                        : 'border-slate-200 bg-white text-slate-600'
                    }`}
                  >
                    <Droplets className="h-3 w-3" /> Flujo
                  </button>
                  <button
                    type="button"
                    onClick={() => setXrayMode((v) => !v)}
                    className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 text-[11px] font-semibold ${
                      xrayMode
                        ? 'border-amber-600 bg-amber-50 text-amber-800'
                        : 'border-slate-200 bg-white text-slate-600'
                    }`}
                  >
                    <Eye className="h-3 w-3" /> Transparencia
                  </button>
                  <button
                    type="button"
                    onClick={() => flyToPresetRef.current?.('general')}
                    title="Reiniciar cámara"
                    className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-100"
                  >
                    <RotateCcw className="h-3 w-3" />
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Selected Component Specifications Card rendered cleanly BELOW the 3D scene */}
      {!isFullscreen && selectedSpec && (
        <div className="rounded-xl border border-slate-300 bg-white p-3.5 shadow-sm">
          {specCardContent}
        </div>
      )}
    </div>
  );
});

FirePiping3DViewer.displayName = 'FirePiping3DViewer';
