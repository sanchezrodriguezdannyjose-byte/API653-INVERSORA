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
    renderer.toneMappingExposure = 1.06;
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
    scene.background = new THREE.Color('#a8c4e0');
    scene.fog = new THREE.Fog('#c8d9e6', 38, 128);
    sceneRef.current = scene;

    // Studio environment map for crisp metallic, glass & weathered paint reflections
    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const envTex = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTex;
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
    controls.maxDistance = 46;
    controls.maxPolarAngle = Math.PI * 0.495;
    controls.touches = {
      ONE: THREE.TOUCH.ROTATE,
      TWO: THREE.TOUCH.DOLLY_PAN,
    };
    controls.update();
    controlsRef.current = controls;

    // === 3-Point Tropical Outdoor Sunlight Rig ===
    const hemiLight = new THREE.HemisphereLight('#cde4ff', '#7d7158', 0.88);
    scene.add(hemiLight);

    const sunLight = new THREE.DirectionalLight('#fff2d6', 2.25);
    sunLight.position.set(16, 24, 15);
    if (!isSoftwareGl) {
      sunLight.castShadow = true;
      sunLight.shadow.mapSize.set(2048, 2048);
      sunLight.shadow.camera.near = 2;
      sunLight.shadow.camera.far = 75;
      sunLight.shadow.camera.left = -20;
      sunLight.shadow.camera.right = 20;
      sunLight.shadow.camera.top = 18;
      sunLight.shadow.camera.bottom = -18;
      sunLight.shadow.bias = -0.0004;
      sunLight.shadow.normalBias = 0.025;
    }
    scene.add(sunLight);

    const rimLight = new THREE.DirectionalLight('#bad7f5', 0.58);
    rimLight.position.set(-16, 9, -14);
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
        bumpScale: 0.026,
        roughnessMap: tex.pipeRustRough,
        roughness: 0.88,
        metalness: 0.28,
      })
    );

    const pipeRustDarkMat = trackMat(
      new THREE.MeshStandardMaterial({
        map: tex.pipeRustColor,
        bumpMap: tex.pipeRustBump,
        bumpScale: 0.03,
        roughness: 0.92,
        metalness: 0.32,
        color: new THREE.Color('#9c6b58'),
      })
    );

    const flangeMat = trackMat(
      new THREE.MeshStandardMaterial({
        map: tex.pipeRustColor,
        bumpMap: tex.pipeRustBump,
        bumpScale: 0.026,
        roughness: 0.86,
        metalness: 0.36,
        color: new THREE.Color('#c99a86'),
      })
    );

    const gasketMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: '#232220',
        roughness: 0.95,
        metalness: 0.05,
      })
    );

    const valveCreamMat = trackMat(
      new THREE.MeshStandardMaterial({
        map: tex.valveCreamColor,
        bumpMap: tex.valveCreamBump,
        bumpScale: 0.015,
        roughness: 0.64,
        metalness: 0.14,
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
        bumpScale: 0.032,
        roughnessMap: tex.concreteRough,
        roughness: 0.94,
        metalness: 0.04,
      })
    );

    const dikeFloorMat = trackMat(
      new THREE.MeshStandardMaterial({
        map: tex.dikeFloorColor,
        bumpMap: tex.dikeFloorBump,
        bumpScale: 0.025,
        roughness: 0.96,
        metalness: 0.0,
      })
    );

    const grassMat = trackMat(
      new THREE.MeshStandardMaterial({
        map: tex.grassBermsColor,
        roughness: 0.94,
        metalness: 0.0,
      })
    );

    const asphaltMat = trackMat(
      new THREE.MeshStandardMaterial({
        map: tex.asphaltColor,
        bumpMap: tex.asphaltBump,
        bumpScale: 0.015,
        roughness: 0.92,
        metalness: 0.02,
      })
    );

    const tankShellMat = trackMat(
      new THREE.MeshStandardMaterial({
        map: tex.tankShellColor,
        bumpMap: tex.tankShellBump,
        bumpScale: 0.028,
        roughnessMap: tex.tankShellRough,
        roughness: 0.82,
        metalness: 0.24,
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

      // Packing gland follower flange + 2 gland bolts
      const gland = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(0.15 * scale, 0.068 * scale, 0.03 * scale)),
        bodyMat
      );
      gland.position.set(0, 0, 0.33 * scale);
      yoke.add(gland);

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
        trackGeo(new THREE.CylinderGeometry(0.068 * scale, 0.08 * scale, 0.095 * scale, 16)),
        bodyMat
      );
      yokeCollar.rotation.x = Math.PI / 2;
      yokeCollar.position.set(0, 0, 0.61 * scale);
      yoke.add(yokeCollar);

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

      addPairedFlange(g, 0.248 * scale, 0.036 * scale, 10, [0, 0.295 * scale, 0], [0, 0, 0]);

      const capDome = new THREE.Mesh(
        trackGeo(
          new THREE.CylinderGeometry(0.11 * scale, 0.195 * scale, 0.048 * scale, 22)
        ),
        pipeRustMat
      );
      capDome.position.set(0, 0.355 * scale, 0);
      g.add(capDome);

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
      const bodyMat = withYellowTape ? bronzeValveMat : bronzeValveMat;
      const body = new THREE.Mesh(
        trackGeo(new THREE.CylinderGeometry(0.068 * scale, 0.078 * scale, 0.17 * scale, 14)),
        bodyMat
      );
      g.add(body);

      const bonnetNut = new THREE.Mesh(
        trackGeo(new THREE.CylinderGeometry(0.045 * scale, 0.055 * scale, 0.055 * scale, 6)),
        bodyMat
      );
      bonnetNut.position.set(0, 0.105 * scale, 0);
      g.add(bonnetNut);

      const stem = new THREE.Mesh(
        trackGeo(new THREE.CylinderGeometry(0.015 * scale, 0.015 * scale, 0.18 * scale, 8)),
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
        trackGeo(new THREE.CylinderGeometry(0.046 * scale, 0.046 * scale, 0.13 * scale, 14)),
        bodyMat
      );
      outlet.rotation.x = Math.PI / 2;
      outlet.position.set(0, -0.02 * scale, 0.08 * scale);
      g.add(outlet);

      const bore = new THREE.Mesh(
        trackGeo(new THREE.CircleGeometry(0.032 * scale, 12)),
        gasketMat
      );
      bore.position.set(0, -0.02 * scale, 0.146 * scale);
      g.add(bore);

      // Multi-strip knotted yellow caution tape wrapping around valve V-03 (exact close-up look!)
      if (withYellowTape) {
        for (let i = 0; i < 3; i++) {
          const wrap = new THREE.Mesh(
            trackGeo(new THREE.TorusGeometry((0.082 + i * 0.008) * scale, 0.018 * scale, 8, 18)),
            yellowTapeMat
          );
          wrap.rotation.x = Math.PI / 2 + (i - 1) * 0.22;
          wrap.rotation.y = i * 0.4;
          wrap.position.y = (-0.01 + i * 0.03) * scale;
          g.add(wrap);
        }
        // Dangling knotted tape tails
        const tailGeo = trackGeo(new THREE.PlaneGeometry(0.055 * scale, 0.2 * scale));
        const t1 = new THREE.Mesh(tailGeo, yellowTapeMat);
        t1.position.set(-0.075 * scale, -0.1 * scale, 0.05 * scale);
        t1.rotation.set(0.25, 0.4, 0.32);
        g.add(t1);
        const t2 = new THREE.Mesh(tailGeo, yellowTapeMat);
        t2.position.set(0.07 * scale, -0.12 * scale, 0.03 * scale);
        t2.rotation.set(-0.18, -0.35, -0.28);
        g.add(t2);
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

      // Concrete footing pedestal sitting flush on crest
      const pedH = 0.38;
      const ped = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(0.58, pedH, 0.58)),
        concreteMat
      );
      ped.position.set(0, pedH / 2 - 0.04, 0);
      g.add(ped);

      // Steel baseplate
      const bp = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(0.38, 0.026, 0.38)),
        galvMat
      );
      bp.position.set(0, pedH - 0.026, 0);
      g.add(bp);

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

      // Welded support post + square/angled ID tag plate on top of spool
      const post = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(0.042, 0.12, 0.042)),
        pipeRustDarkMat
      );
      post.position.set(0.04, 0.135, 0);
      g.add(post);

      const plate = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(0.24, 0.22, 0.018)),
        tagPlateMat
      );
      plate.position.set(0.05, 0.265, 0);
      if (isAngledTag) {
        plate.rotation.y = Math.PI * 0.42;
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

    // === 1. ENVIRONMENT: Sky Dome, Ground, Asphalt, Dike Slope, Floor, Foliage, Mountains ===
    const envGroup = new THREE.Group();

    // Sunlit tropical sky dome with soft cumulus clouds
    const skyDome = new THREE.Mesh(
      trackGeo(new THREE.SphereGeometry(125, 32, 20)),
      skyMat
    );
    envGroup.add(skyDome);

    // Exterior asphalt walkway (+Z side)
    const road = new THREE.Mesh(
      trackGeo(new THREE.PlaneGeometry(88, 13)),
      asphaltMat
    );
    road.rotation.x = -Math.PI / 2;
    road.position.set(0, -0.02, 8.1);
    road.receiveShadow = true;
    envGroup.add(road);

    // Lush grass strip along dike crest where piping stands
    const crestGrass = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(88, 0.2, 3.8)),
      grassMat
    );
    crestGrass.position.set(0, -0.1, 0.2);
    crestGrass.receiveShadow = true;
    envGroup.add(crestGrass);

    // Sloped concrete containment dike wall (front crest → dike floor)
    const dikeSlope = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(88, 4.95, 0.34)),
      concreteMat
    );
    dikeSlope.position.set(0, -1.65, -3.55);
    dikeSlope.rotation.x = 0.82;
    dikeSlope.receiveShadow = true;
    envGroup.add(dikeSlope);

    // Dike containment floor (sandy earth + patchy grass at Y = -3.2)
    const floorY = -3.2;
    const dikeFloor = new THREE.Mesh(
      trackGeo(new THREE.PlaneGeometry(88, 58)),
      dikeFloorMat
    );
    dikeFloor.rotation.x = -Math.PI / 2;
    dikeFloor.position.set(0, floorY, -24);
    dikeFloor.receiveShadow = true;
    envGroup.add(dikeFloor);

    // Rear & side dike concrete walls (enclosing containment basin)
    const rearSlope = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(88, 4.95, 0.34)),
      concreteMat
    );
    rearSlope.position.set(0, -1.65, -36);
    rearSlope.rotation.x = -0.82;
    rearSlope.receiveShadow = true;
    envGroup.add(rearSlope);

    const rightSlope = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.34, 4.95, 36)),
      concreteMat
    );
    rightSlope.position.set(17.5, -1.65, -18.5);
    rightSlope.rotation.z = -0.82;
    rightSlope.receiveShadow = true;
    envGroup.add(rightSlope);

    // Far terrain ground outside rear dike (no floating void)
    const farGround = new THREE.Mesh(
      trackGeo(new THREE.PlaneGeometry(210, 150)),
      grassMat
    );
    farGround.rotation.x = -Math.PI / 2;
    farGround.position.set(0, -0.15, -75);
    farGround.receiveShadow = true;
    envGroup.add(farGround);

    // Soft layered El Ávila mountain range silhouettes fading into horizon haze
    const ridgeMatFar = trackMat(
      new THREE.MeshStandardMaterial({
        color: '#5a7268',
        roughness: 1,
        metalness: 0,
      })
    );
    const ridgeMatNear = trackMat(
      new THREE.MeshStandardMaterial({
        color: '#4e6c54',
        roughness: 1,
        metalness: 0,
      })
    );
    const ridgeGeo = trackGeo(new THREE.SphereGeometry(28, 18, 12, 0, Math.PI * 2, 0, Math.PI / 2));
    const peaks: Array<[number, number, number, number, number, boolean]> = [
      [-48, -1.0, -88, 1.85, 0.68, false],
      [-14, -1.0, -96, 2.25, 0.85, false],
      [26, -1.0, -92, 1.95, 0.72, false],
      [62, -1.0, -85, 1.65, 0.62, false],
      [-32, -0.5, -68, 1.35, 0.36, true],
      [12, -0.5, -72, 1.55, 0.4, true],
      [44, -0.5, -66, 1.28, 0.34, true],
    ];
    peaks.forEach(([px, py, pz, sx, sy, near]) => {
      const pk = new THREE.Mesh(ridgeGeo, near ? ridgeMatNear : ridgeMatFar);
      pk.position.set(px, py, pz);
      pk.scale.set(sx, sy, 0.78);
      envGroup.add(pk);
    });

    // Instanced tropical trees behind rear dike
    const treeRng = seededRand(4242);
    const treeCount = 46;
    const crownGeo = trackGeo(new THREE.IcosahedronGeometry(1.9, 1));
    const crownMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: '#ffffff',
        roughness: 0.92,
        metalness: 0.0,
      })
    );
    const treeCrowns = new THREE.InstancedMesh(crownGeo, crownMat, treeCount);
    const dummy = new THREE.Object3D();
    const tint = new THREE.Color();
    for (let i = 0; i < treeCount; i++) {
      const tx = -42 + treeRng() * 88;
      const tz = -46 - treeRng() * 20;
      const sc = 0.75 + treeRng() * 0.95;
      dummy.position.set(tx, 1.6 * sc, tz);
      dummy.scale.set(sc * 1.15, sc * (0.72 + treeRng() * 0.25), sc);
      dummy.rotation.set(0, treeRng() * Math.PI * 2, 0);
      dummy.updateMatrix();
      treeCrowns.setMatrixAt(i, dummy.matrix);
      tint.setHSL(0.26 + (treeRng() - 0.5) * 0.05, 0.34 + treeRng() * 0.14, 0.26 + treeRng() * 0.1);
      treeCrowns.setColorAt(i, tint);
    }
    treeCrowns.instanceMatrix.needsUpdate = true;
    if (treeCrowns.instanceColor) treeCrowns.instanceColor.needsUpdate = true;
    treeCrowns.computeBoundingSphere();
    envGroup.add(treeCrowns);

    // Instanced grass tufts & creeping weeds along crest asphalt edge and pedestals (super crisp close-up!)
    const tuftRng = seededRand(7777);
    const tuftCount = 135;
    const tuftGeo = trackGeo(new THREE.ConeGeometry(0.08, 0.16, 4));
    const tuftMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: '#ffffff',
        roughness: 0.95,
        metalness: 0.0,
      })
    );
    const grassTufts = new THREE.InstancedMesh(tuftGeo, tuftMat, tuftCount);
    for (let i = 0; i < tuftCount; i++) {
      let gx: number;
      let gz: number;
      if (i < 95) {
        // Along asphalt crest edge & around riser
        gx = -8.5 + tuftRng() * 19;
        gz = -1.6 + tuftRng() * 3.45;
      } else {
        // Clustered around SOP-01 and SOP-02 concrete footings
        const aroundRight = i % 2 === 0;
        const cx = aroundRight ? 3.2 : -2.42;
        gx = cx + (tuftRng() - 0.5) * 1.15;
        gz = (tuftRng() - 0.5) * 1.15;
      }
      const sc = 0.7 + tuftRng() * 0.95;
      dummy.position.set(gx, 0.04 * sc, gz);
      dummy.scale.set(sc * (0.8 + tuftRng() * 0.5), sc, sc * 0.8);
      dummy.rotation.set((tuftRng() - 0.5) * 0.28, tuftRng() * Math.PI * 2, (tuftRng() - 0.5) * 0.28);
      dummy.updateMatrix();
      grassTufts.setMatrixAt(i, dummy.matrix);
      tint.setHSL(0.24 + (tuftRng() - 0.5) * 0.05, 0.42 + tuftRng() * 0.14, 0.28 + tuftRng() * 0.11);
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

    // Cylindrical steel shell with vertical rust + weld courses + blue bottom band
    const shell = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(tankR, tankR, tankH, 64, 1, false)),
      tankShellMat
    );
    shell.position.set(0, tankH / 2 + 0.12, 0);
    shell.rotation.y = 0.25;
    tankGroup.add(shell);

    // Conical roof
    const roof = new THREE.Mesh(
      trackGeo(new THREE.ConeGeometry(tankR + 0.1, 1.38, 56)),
      tankShellMat
    );
    roof.position.set(0, tankH + 0.78, 0);
    tankGroup.add(roof);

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

    // Lower shell manway (dark cavity + cream bolted collar)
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

    // Lower flanged fire-water inlet stub on right tank base
    const baseLine = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.145, 0.145, 2.2, 18)),
      pipeRustMat
    );
    baseLine.rotation.z = Math.PI / 2;
    baseLine.position.set(tankR + 0.8, 0.42, 3.2);
    tankGroup.add(baseLine);
    addFlange(tankGroup, 0.24, 0.04, 8, [tankR + 0.12, 0.42, 3.2], [0, 0, Math.PI / 2]);

    registerComponent('tank-t2301', tankGroup);

    // === 3. FIRE-FIGHTING PIPING MANIFOLD (Faithful 1:1 Layout from all 6 Field Photos) ===
    const mainPipeY = 1.62;
    const upperBranchY = 1.98;
    const lowerBranchY = 1.26;
    const inletX = -3.25;
    const leftHeaderX = -1.1;
    const rightHeaderX = 2.25;

    // 3.1 Acometida Vertical Principal (Riser) + rear sloped auxiliary pipe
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
    // Sloped auxiliary pipe behind riser (visible in Photo 1)
    const auxSloped = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.068, 0.068, 3.6, 16)),
      pipeRustMat
    );
    auxSloped.position.set(inletX - 0.18, 0.16, -0.92);
    auxSloped.rotation.x = 0.08;
    auxSloped.rotation.z = 1.38;
    riserGroup.add(auxSloped);
    registerComponent('riser-inlet', riserGroup);

    // 3.2 Main White/Cream Gate Valve (V-01) mounted vertically on inlet riser, wheel facing +Z
    const v01Group = new THREE.Group();
    const v01 = buildGateValve(1.18, valveCreamMat, true);
    v01.rotation.z = Math.PI / 2;
    v01.position.set(inletX, 1.0, 0);
    v01Group.add(v01);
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

    const v86Body = buildSmallDrainValve(1.22, false);
    v86Body.position.set(inletX - 1.18, mainPipeY, 0);
    v86Body.rotation.z = Math.PI / 2;
    v86Body.rotation.y = Math.PI / 2;
    v86Group.add(v86Body);

    // End cap + hanging chain arc
    const endCap = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.068, 0.068, 0.065, 16)),
      bronzeValveMat
    );
    endCap.rotation.z = Math.PI / 2;
    endCap.position.set(inletX - 1.34, mainPipeY, 0);
    v86Group.add(endCap);

    const chainCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(inletX - 1.34, mainPipeY - 0.055, 0),
      new THREE.Vector3(inletX - 1.25, mainPipeY - 0.2, 0.025),
      new THREE.Vector3(inletX - 1.16, mainPipeY - 0.085, 0),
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

    // 3.10 Outgoing Horizontal Run + Exact U-Bend Drop Loop down the Concrete Slope toward Tank T-23-01
    const elbowGroup = new THREE.Group();
    const outRunCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(rightHeaderX + 0.57, mainPipeY, 0),
      new THREE.Vector3(3.6, mainPipeY, 0),
      new THREE.Vector3(4.92, mainPipeY, 0),
      new THREE.Vector3(5.48, mainPipeY - 0.18, -0.05),
      new THREE.Vector3(5.58, mainPipeY - 0.72, -0.22),
      new THREE.Vector3(5.16, mainPipeY - 1.08, -0.45),
      new THREE.Vector3(4.65, mainPipeY - 1.48, -1.65),
      new THREE.Vector3(3.85, -0.75, -3.55),
      new THREE.Vector3(2.95, floorY + 0.28, -5.8),
      new THREE.Vector3(2.35, floorY + 0.28, -11.5),
      new THREE.Vector3(tankX + tankR + 0.4, floorY + 0.42, tankZ + 3.2),
    ]);

    const outPipe = new THREE.Mesh(
      trackGeo(new THREE.TubeGeometry(outRunCurve, 84, 0.148, 22, false)),
      pipeRustMat
    );
    elbowGroup.add(outPipe);

    // Butt-weld seam collars along curved elbow & slope matching field close-up
    const weldT = [0.16, 0.27, 0.34, 0.41, 0.51];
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

    // Two thin rusty steel rebar vertical support props wedged under the U-bend curve onto the dike slope
    const rebarT = [0.37, 0.43];
    rebarT.forEach((t) => {
      const p = outRunCurve.getPointAt(t);
      const rodH = Math.max(0.55, Math.abs(p.y - (-0.8 - Math.abs(p.z) * 0.4)));
      const rod = new THREE.Mesh(
        trackGeo(new THREE.CylinderGeometry(0.016, 0.016, rodH, 8)),
        rebarMat
      );
      rod.position.set(p.x, p.y - rodH / 2 - 0.11, p.z);
      elbowGroup.add(rod);
    });
    registerComponent('elbow-dike-drop', elbowGroup);

    // 3.11 Auxiliary Yellow-Taped Vent/Sample Gate Valve (V-03) mounted at ~35° on front side before 90° bend
    const v03Group = new THREE.Group();
    const v03 = buildSmallDrainValve(1.06, true);
    v03.position.set(4.82, mainPipeY + 0.06, 0.185);
    v03.rotation.x = 0.28;
    v03Group.add(v03);
    registerComponent('valve-vent-yellow', v03Group);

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

    spawnArrows(inletCurve, 5, 0.34);
    spawnArrows(upperCurve, 5, 0.32);
    spawnArrows(lowerCurve, 5, 0.32);
    spawnArrows(outRunCurve, 11, 0.16);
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

      if (highlightRing.visible) {
        highlightRing.quaternion.copy(camera.quaternion);
      }

      controls.update();
      renderer.render(scene, camera);

      const keepRunning = showFlowRef.current || Boolean(camTransition);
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
                Modelo 3D · T-23-01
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
