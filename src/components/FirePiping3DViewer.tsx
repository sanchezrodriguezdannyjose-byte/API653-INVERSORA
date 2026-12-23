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
  Tag,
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
const _projVec = new THREE.Vector3();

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
  const [showLabels, setShowLabels] = useState<boolean>(true);
  const [showFlow, setShowFlow] = useState<boolean>(true);
  const [xrayMode, setXrayMode] = useState<boolean>(false);
  const [dockCollapsed, setDockCollapsed] = useState<boolean>(false);
  const [showHeaderBadge, setShowHeaderBadge] = useState<boolean>(true);
  const [isFullscreen, setIsFullscreen] = useState<boolean>(false);
  const [selectedSpec, setSelectedSpec] =
    useState<FirePipingComponentSpec | null>(null);
  const [labelPositions, setLabelPositions] = useState<
    Array<{
      id: string;
      callout: number;
      tag: string;
      x: number;
      y: number;
      visible: boolean;
      severity: 'alta' | 'media' | 'baja';
    }>
  >([]);

  // Mutable refs so React state toggles never tear down WebGL
  const showLabelsRef = useRef(showLabels);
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
    showLabelsRef.current = showLabels;
    triggerRenderRef.current?.();
  }, [showLabels]);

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
    renderer.toneMappingExposure = 1.08;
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
    scene.background = new THREE.Color('#b6cce0');
    scene.fog = new THREE.Fog('#c8d9e8', 32, 115);
    sceneRef.current = scene;

    // Mandatory studio environment map for realistic PBR reflections
    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const envTex = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTex;
    pmremGenerator.dispose();

    const width = mount.clientWidth || 640;
    const height = mount.clientHeight || 480;
    const camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 180);
    camera.position.set(1.2, 3.2, 10.2);
    cameraRef.current = camera;

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.set(0.6, 1.3, -1.0);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.07;
    controls.enablePan = true;
    controls.enableZoom = true;
    controls.enableRotate = true;
    controls.minDistance = 1.1;
    controls.maxDistance = 42;
    controls.maxPolarAngle = Math.PI * 0.495;
    controls.touches = {
      ONE: THREE.TOUCH.ROTATE,
      TWO: THREE.TOUCH.DOLLY_PAN,
    };
    controls.update();
    controlsRef.current = controls;

    // === 3-Point Outdoor Sunlight Rig ===
    const hemiLight = new THREE.HemisphereLight('#d4e8ff', '#7d735b', 0.92);
    scene.add(hemiLight);

    const sunLight = new THREE.DirectionalLight('#fff4dc', 2.15);
    sunLight.position.set(14, 22, 16);
    if (!isSoftwareGl) {
      sunLight.castShadow = true;
      sunLight.shadow.mapSize.set(2048, 2048);
      sunLight.shadow.camera.near = 2;
      sunLight.shadow.camera.far = 65;
      sunLight.shadow.camera.left = -16;
      sunLight.shadow.camera.right = 16;
      sunLight.shadow.camera.top = 16;
      sunLight.shadow.camera.bottom = -16;
      sunLight.shadow.bias = -0.0005;
      sunLight.shadow.normalBias = 0.025;
    }
    scene.add(sunLight);

    const rimLight = new THREE.DirectionalLight('#bcd9f5', 0.62);
    rimLight.position.set(-14, 8, -14);
    scene.add(rimLight);

    // === Procedural PBR Texture Pack ===
    const maxAniso = renderer.capabilities.getMaxAnisotropy();
    const tex = createFirePipingTextures(maxAniso);

    // === Materials ===
    const pipeRustMat = new THREE.MeshStandardMaterial({
      map: tex.pipeRustColor,
      bumpMap: tex.pipeRustBump,
      bumpScale: 0.018,
      roughnessMap: tex.pipeRustRough,
      roughness: 0.86,
      metalness: 0.28,
    });

    const flangeMat = new THREE.MeshStandardMaterial({
      map: tex.pipeRustColor,
      bumpMap: tex.pipeRustBump,
      bumpScale: 0.022,
      roughness: 0.88,
      metalness: 0.34,
      color: new THREE.Color('#c89c8a'),
    });

    const valveCreamMat = new THREE.MeshStandardMaterial({
      map: tex.valveCreamColor,
      bumpMap: tex.valveCreamBump,
      bumpScale: 0.012,
      roughness: 0.68,
      metalness: 0.14,
    });

    const handwheelMat = new THREE.MeshStandardMaterial({
      color: '#1b1d20',
      roughness: 0.42,
      metalness: 0.62,
    });

    const boltSteelMat = new THREE.MeshStandardMaterial({
      color: '#6e4e3a',
      roughness: 0.72,
      metalness: 0.68,
    });

    const galvMat = new THREE.MeshStandardMaterial({
      map: tex.galvSteelColor,
      roughness: 0.38,
      metalness: 0.78,
    });

    const bronzeValveMat = new THREE.MeshStandardMaterial({
      color: '#7e6e54',
      roughness: 0.56,
      metalness: 0.62,
    });

    const yellowTapeMat = new THREE.MeshStandardMaterial({
      map: tex.yellowTapeColor,
      roughness: 0.52,
      metalness: 0.05,
    });

    const concreteMat = new THREE.MeshStandardMaterial({
      map: tex.concreteColor,
      roughnessMap: tex.concreteRough,
      roughness: 0.94,
      metalness: 0.04,
    });

    const dikeFloorMat = new THREE.MeshStandardMaterial({
      map: tex.dikeFloorColor,
      roughness: 0.96,
      metalness: 0.0,
    });

    const grassMat = new THREE.MeshStandardMaterial({
      map: tex.grassBermsColor,
      roughness: 0.94,
      metalness: 0.0,
    });

    const asphaltMat = new THREE.MeshStandardMaterial({
      map: tex.asphaltColor,
      roughness: 0.9,
      metalness: 0.02,
    });

    const tankShellMat = new THREE.MeshStandardMaterial({
      map: tex.tankShellColor,
      bumpMap: tex.tankShellBump,
      bumpScale: 0.02,
      roughness: 0.78,
      metalness: 0.25,
    });

    const sphereMat = new THREE.MeshStandardMaterial({
      map: tex.sphereShellColor,
      roughness: 0.68,
      metalness: 0.22,
    });

    const anacoPlateMat = new THREE.MeshStandardMaterial({
      map: tex.anacoPlateColor,
      roughness: 0.76,
      metalness: 0.38,
    });

    const tagPlateMat = new THREE.MeshStandardMaterial({
      map: tex.tagPlateColor,
      roughness: 0.84,
      metalness: 0.48,
      side: THREE.DoubleSide,
    });

    const gaugeDialMat = new THREE.MeshStandardMaterial({
      map: tex.gaugeDialColor,
      roughness: 0.28,
      metalness: 0.05,
    });

    const gaugeBezelMat = new THREE.MeshStandardMaterial({
      color: '#575d66',
      roughness: 0.32,
      metalness: 0.82,
    });

    const rebarMat = new THREE.MeshStandardMaterial({
      color: '#5e3c2d',
      roughness: 0.86,
      metalness: 0.58,
    });

    const flowMat = new THREE.MeshStandardMaterial({
      color: '#0ea5e9',
      emissive: '#0284c7',
      emissiveIntensity: 0.85,
      roughness: 0.2,
      metalness: 0.1,
    });

    const allMaterials: THREE.Material[] = [
      pipeRustMat,
      flangeMat,
      valveCreamMat,
      handwheelMat,
      boltSteelMat,
      galvMat,
      bronzeValveMat,
      yellowTapeMat,
      concreteMat,
      dikeFloorMat,
      grassMat,
      asphaltMat,
      tankShellMat,
      sphereMat,
      anacoPlateMat,
      tagPlateMat,
      gaugeDialMat,
      gaugeBezelMat,
      rebarMat,
      flowMat,
    ];

    const allGeometries: THREE.BufferGeometry[] = [];
    const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
      allGeometries.push(g);
      return g;
    };

    // Component group registry for tap selection & emissive highlight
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

    // Highlight ring indicator around selected component
    const highlightRingMat = new THREE.MeshBasicMaterial({
      color: '#0284c7',
      transparent: true,
      opacity: 0.82,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    allMaterials.push(highlightRingMat);
    const highlightRing = new THREE.Mesh(
      trackGeo(new THREE.RingGeometry(0.45, 0.54, 48)),
      highlightRingMat
    );
    highlightRing.visible = false;
    scene.add(highlightRing);

    // === Reusable Mechanical Sub-Assembly Builders ===
    const boltGeo = trackGeo(new THREE.CylinderGeometry(0.022, 0.022, 0.05, 6));

    function addFlange(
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

      const disc = new THREE.Mesh(
        trackGeo(new THREE.CylinderGeometry(radius, radius, thickness, 24)),
        mat
      );
      fg.add(disc);

      // Bolt circle
      const boltR = radius * 0.78;
      for (let i = 0; i < boltsCount; i++) {
        const ang = (i / boltsCount) * Math.PI * 2;
        const b = new THREE.Mesh(boltGeo, boltSteelMat);
        b.scale.set(
          Math.max(0.7, radius / 0.22),
          thickness / 0.038,
          Math.max(0.7, radius / 0.22)
        );
        b.position.set(Math.cos(ang) * boltR, 0, Math.sin(ang) * boltR);
        fg.add(b);
      }
      parent.add(fg);
      return fg;
    }

    function buildHandwheel(
      radius: number,
      tubeRadius: number,
      spokes = 6
    ): THREE.Group {
      const wg = new THREE.Group();
      const rim = new THREE.Mesh(
        trackGeo(new THREE.TorusGeometry(radius, tubeRadius, 12, 32)),
        handwheelMat
      );
      wg.add(rim);

      const hub = new THREE.Mesh(
        trackGeo(
          new THREE.CylinderGeometry(radius * 0.2, radius * 0.22, tubeRadius * 2.4, 16)
        ),
        handwheelMat
      );
      hub.rotation.x = Math.PI / 2;
      wg.add(hub);

      const nut = new THREE.Mesh(
        trackGeo(new THREE.CylinderGeometry(radius * 0.1, radius * 0.1, tubeRadius * 3.4, 6)),
        boltSteelMat
      );
      nut.rotation.x = Math.PI / 2;
      wg.add(nut);

      const spokeGeo = trackGeo(
        new THREE.CylinderGeometry(tubeRadius * 0.62, tubeRadius * 0.68, radius * 0.94, 8)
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
     * Realistic flanged OS&Y Gate Valve (cream painted body + black spoked handwheel)
     * Local axis: pipe runs along X, stem extends along +Z (front!)
     */
    function buildGateValve(
      scale: number,
      bodyMat: THREE.Material = valveCreamMat,
      stemAlongZ = true
    ): THREE.Group {
      const g = new THREE.Group();
      const rPipe = 0.11 * scale;
      const rFlange = 0.22 * scale;
      const faceToFace = 0.46 * scale;

      // Center body cavity
      const body = new THREE.Mesh(
        trackGeo(new THREE.SphereGeometry(rPipe * 1.45, 20, 16)),
        bodyMat
      );
      body.scale.set(1.15, 1.08, 1.05);
      g.add(body);

      // Through-bore cylindrical necks
      const neck = new THREE.Mesh(
        trackGeo(new THREE.CylinderGeometry(rPipe, rPipe, faceToFace, 20)),
        bodyMat
      );
      neck.rotation.z = Math.PI / 2;
      g.add(neck);

      // End flanges with bolts
      addFlange(g, rFlange, 0.042 * scale, 8, [-faceToFace / 2, 0, 0], [0, 0, Math.PI / 2], bodyMat);
      addFlange(g, rFlange, 0.042 * scale, 8, [faceToFace / 2, 0, 0], [0, 0, Math.PI / 2], bodyMat);

      // Bonnet + bolted bonnet flange + OS&Y yoke
      const yoke = new THREE.Group();
      if (!stemAlongZ) {
        yoke.rotation.x = -Math.PI / 2;
      }

      const bonnetFlange = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(0.24 * scale, 0.34 * scale, 0.055 * scale)),
        bodyMat
      );
      bonnetFlange.position.set(0, 0, 0.14 * scale);
      yoke.add(bonnetFlange);

      const bonnetDome = new THREE.Mesh(
        trackGeo(new THREE.CylinderGeometry(0.08 * scale, 0.13 * scale, 0.16 * scale, 16)),
        bodyMat
      );
      bonnetDome.rotation.x = Math.PI / 2;
      bonnetDome.position.set(0, 0, 0.24 * scale);
      yoke.add(bonnetDome);

      // Twin yoke arms
      const armGeo = trackGeo(
        new THREE.BoxGeometry(0.036 * scale, 0.042 * scale, 0.36 * scale)
      );
      const armTop = new THREE.Mesh(armGeo, bodyMat);
      armTop.position.set(0, 0.075 * scale, 0.43 * scale);
      armTop.rotation.x = 0.08;
      yoke.add(armTop);

      const armBot = new THREE.Mesh(armGeo, bodyMat);
      armBot.position.set(0, -0.075 * scale, 0.43 * scale);
      armBot.rotation.x = -0.08;
      yoke.add(armBot);

      const yokeCollar = new THREE.Mesh(
        trackGeo(new THREE.CylinderGeometry(0.068 * scale, 0.078 * scale, 0.09 * scale, 14)),
        bodyMat
      );
      yokeCollar.rotation.x = Math.PI / 2;
      yokeCollar.position.set(0, 0, 0.6 * scale);
      yoke.add(yokeCollar);

      // Threaded stem
      const stem = new THREE.Mesh(
        trackGeo(new THREE.CylinderGeometry(0.02 * scale, 0.02 * scale, 0.46 * scale, 10)),
        boltSteelMat
      );
      stem.rotation.x = Math.PI / 2;
      stem.position.set(0, 0, 0.46 * scale);
      yoke.add(stem);

      // Handwheel on front (+Z)
      const hw = buildHandwheel(0.32 * scale, 0.024 * scale, 6);
      hw.position.set(0, 0, 0.67 * scale);
      yoke.add(hw);

      g.add(yoke);
      return g;
    }

    /**
     * Realistic Bolted-Bonnet Swing Check Valve ("ANACO")
     * Pipe runs along X; bolted cover on +Y
     */
    function buildAnacoCheckValve(scale: number): THREE.Group {
      const g = new THREE.Group();
      const rPipe = 0.12 * scale;
      const rFlange = 0.23 * scale;
      const len = 0.64 * scale;

      const bodySphere = new THREE.Mesh(
        trackGeo(new THREE.SphereGeometry(0.24 * scale, 24, 18)),
        pipeRustMat
      );
      bodySphere.scale.set(1.18, 0.94, 1.0);
      g.add(bodySphere);

      const necks = new THREE.Mesh(
        trackGeo(new THREE.CylinderGeometry(rPipe, rPipe, len, 20)),
        pipeRustMat
      );
      necks.rotation.z = Math.PI / 2;
      g.add(necks);

      // Flanges with 8 bolts each
      addFlange(g, rFlange, 0.044 * scale, 8, [-len / 2, 0, 0], [0, 0, Math.PI / 2]);
      addFlange(g, rFlange, 0.044 * scale, 8, [len / 2, 0, 0], [0, 0, Math.PI / 2]);

      // Heavy bolted top bonnet cover
      const neckTop = new THREE.Mesh(
        trackGeo(new THREE.CylinderGeometry(0.18 * scale, 0.2 * scale, 0.18 * scale, 20)),
        pipeRustMat
      );
      neckTop.position.set(0, 0.19 * scale, 0);
      g.add(neckTop);

      addFlange(g, 0.245 * scale, 0.042 * scale, 8, [0, 0.275 * scale, 0], [0, 0, 0]);
      addFlange(g, 0.245 * scale, 0.04 * scale, 8, [0, 0.318 * scale, 0], [0, 0, 0]);

      const capDome = new THREE.Mesh(
        trackGeo(
          new THREE.CylinderGeometry(0.12 * scale, 0.19 * scale, 0.048 * scale, 18)
        ),
        pipeRustMat
      );
      capDome.position.set(0, 0.348 * scale, 0);
      g.add(capDome);

      // Hinge pin bosses
      const pin = new THREE.Mesh(
        trackGeo(new THREE.CylinderGeometry(0.032 * scale, 0.032 * scale, 0.5 * scale, 10)),
        boltSteelMat
      );
      pin.rotation.x = Math.PI / 2;
      pin.position.set(-0.08 * scale, 0.14 * scale, 0);
      g.add(pin);

      // Embossed ANACO plaque front & back
      const plateGeo = trackGeo(new THREE.PlaneGeometry(0.24 * scale, 0.09 * scale));
      const plateFront = new THREE.Mesh(plateGeo, anacoPlateMat);
      plateFront.position.set(0, -0.02 * scale, 0.242 * scale);
      g.add(plateFront);

      const plateBack = new THREE.Mesh(plateGeo, anacoPlateMat);
      plateBack.position.set(0, -0.02 * scale, -0.242 * scale);
      plateBack.rotation.y = Math.PI;
      g.add(plateBack);

      return g;
    }

    /**
     * Small auxiliary / drain gate valve
     */
    function buildSmallDrainValve(
      scale: number,
      withYellowTape = false
    ): THREE.Group {
      const g = new THREE.Group();
      const body = new THREE.Mesh(
        trackGeo(new THREE.CylinderGeometry(0.065 * scale, 0.075 * scale, 0.16 * scale, 12)),
        withYellowTape ? yellowTapeMat : bronzeValveMat
      );
      g.add(body);

      const stem = new THREE.Mesh(
        trackGeo(new THREE.CylinderGeometry(0.016 * scale, 0.016 * scale, 0.2 * scale, 8)),
        boltSteelMat
      );
      stem.position.set(0, 0.14 * scale, 0);
      g.add(stem);

      const hw = buildHandwheel(0.11 * scale, 0.014 * scale, 5);
      hw.rotation.x = Math.PI / 2;
      hw.position.set(0, 0.24 * scale, 0);
      g.add(hw);

      const outlet = new THREE.Mesh(
        trackGeo(new THREE.CylinderGeometry(0.042 * scale, 0.042 * scale, 0.12 * scale, 12)),
        bronzeValveMat
      );
      outlet.rotation.x = Math.PI / 2;
      outlet.position.set(0, -0.02 * scale, 0.08 * scale);
      g.add(outlet);

      return g;
    }

    /**
     * Galvanized C-channel pedestal support + U-bolt + concrete footing with anchor bolts
     */
    function buildPipeSupport(
      x: number,
      pipeBottomY: number,
      pipeRadius: number,
      withLooseRock = false
    ): THREE.Group {
      const g = new THREE.Group();
      g.position.set(x, 0, 0);

      // Concrete footing pedestal sitting flush at Y = 0
      const pedH = 0.36;
      const ped = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(0.56, pedH, 0.56)),
        concreteMat
      );
      ped.position.set(0, pedH / 2 - 0.04, 0);
      g.add(ped);

      // Steel baseplate
      const bp = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(0.36, 0.025, 0.36)),
        galvMat
      );
      bp.position.set(0, pedH - 0.028, 0);
      g.add(bp);

      // 4 anchor bolts
      const anchors: Array<[number, number]> = [
        [-0.13, -0.13],
        [0.13, -0.13],
        [-0.13, 0.13],
        [0.13, 0.13],
      ];
      anchors.forEach(([ax, az]) => {
        const bolt = new THREE.Mesh(
          trackGeo(new THREE.CylinderGeometry(0.018, 0.018, 0.06, 6)),
          boltSteelMat
        );
        bolt.position.set(ax, pedH + 0.005, az);
        g.add(bolt);
      });

      // Small loose rock seen in field photo SOP-02
      if (withLooseRock) {
        const rock = new THREE.Mesh(
          trackGeo(new THREE.DodecahedronGeometry(0.075, 0)),
          concreteMat
        );
        rock.scale.set(1.2, 0.72, 0.95);
        rock.position.set(0.08, pedH + 0.03, 0.18);
        g.add(rock);
      }

      // Galvanized C-channel vertical post
      const postH = pipeBottomY - (pedH - 0.02) - 0.04;
      const postY = pedH - 0.02 + postH / 2;
      const web = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(0.025, postH, 0.14)),
        galvMat
      );
      web.position.set(-0.045, postY, 0);
      g.add(web);
      const fl1 = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(0.09, postH, 0.02)),
        galvMat
      );
      fl1.position.set(0, postY, 0.06);
      g.add(fl1);
      const fl2 = fl1.clone();
      fl2.position.z = -0.06;
      g.add(fl2);

      // Top galvanized saddle channel beam
      const saddle = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(0.18, 0.045, 0.44)),
        galvMat
      );
      saddle.position.set(0, pipeBottomY - 0.022, 0);
      g.add(saddle);

      // Curved U-bolt clamp wrapping over the pipe
      const uBolt = new THREE.Mesh(
        trackGeo(
          new THREE.TorusGeometry(pipeRadius + 0.018, 0.014, 10, 28, Math.PI * 1.1)
        ),
        galvMat
      );
      uBolt.position.set(0, pipeBottomY + pipeRadius, 0);
      uBolt.rotation.y = Math.PI / 2;
      uBolt.rotation.z = -0.15;
      g.add(uBolt);

      return g;
    }

    /**
     * Pressure Gauge (PI) + metal ID tag plate welded above branch spool
     */
    function buildPressureGaugeAndTag(isAngledTag = false): THREE.Group {
      const g = new THREE.Group();

      // Vertical brass stem from pipe top
      const stem = new THREE.Mesh(
        trackGeo(new THREE.CylinderGeometry(0.016, 0.018, 0.1, 10)),
        bronzeValveMat
      );
      stem.position.set(0, 0.03, 0.18);
      stem.rotation.x = Math.PI / 2;
      g.add(stem);

      // Gauge bezel housing
      const bezel = new THREE.Mesh(
        trackGeo(new THREE.CylinderGeometry(0.075, 0.075, 0.042, 24)),
        gaugeBezelMat
      );
      bezel.rotation.x = Math.PI / 2;
      bezel.position.set(0, 0.03, 0.22);
      g.add(bezel);

      // Crisp dial face
      const dial = new THREE.Mesh(
        trackGeo(new THREE.CircleGeometry(0.066, 24)),
        gaugeDialMat
      );
      dial.position.set(0, 0.03, 0.243);
      g.add(dial);

      // Rectangular ID tag plate welded on top of spool
      const post = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(0.04, 0.12, 0.04)),
        pipeRustMat
      );
      post.position.set(0.04, 0.14, 0);
      g.add(post);

      const plate = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(0.24, 0.22, 0.018)),
        tagPlateMat
      );
      plate.position.set(0.05, 0.27, 0);
      if (isAngledTag) {
        plate.rotation.y = Math.PI * 0.42;
        plate.scale.set(0.9, 0.82, 1);
      }
      g.add(plate);

      return g;
    }

    // === 1. ENVIRONMENT: Ground, Asphalt Berm, Concrete Dike Slope, Floor, Tank T-23-01, Spheres, Mountains ===
    const envGroup = new THREE.Group();

    // Exterior asphalt walkway (+Z side)
    const road = new THREE.Mesh(
      trackGeo(new THREE.PlaneGeometry(80, 12)),
      asphaltMat
    );
    road.rotation.x = -Math.PI / 2;
    road.position.set(0, -0.02, 7.6);
    road.receiveShadow = true;
    envGroup.add(road);

    // Grass strip along dike crest where piping stands
    const crestGrass = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(80, 0.18, 3.6)),
      grassMat
    );
    crestGrass.position.set(0, -0.09, 0.2);
    crestGrass.receiveShadow = true;
    envGroup.add(crestGrass);

    // Sloped concrete containment dike wall (front crest → dike floor)
    const dikeSlopeGeo = trackGeo(new THREE.BoxGeometry(80, 4.9, 0.32));
    const dikeSlope = new THREE.Mesh(dikeSlopeGeo, concreteMat);
    dikeSlope.position.set(0, -1.65, -3.55);
    dikeSlope.rotation.x = 0.82; // sloping inward down toward -Z
    dikeSlope.receiveShadow = true;
    envGroup.add(dikeSlope);

    // Dike containment floor (sandy earth + patchy grass at Y = -3.2)
    const floorY = -3.2;
    const dikeFloor = new THREE.Mesh(
      trackGeo(new THREE.PlaneGeometry(80, 56)),
      dikeFloorMat
    );
    dikeFloor.rotation.x = -Math.PI / 2;
    dikeFloor.position.set(0, floorY, -24);
    dikeFloor.receiveShadow = true;
    envGroup.add(dikeFloor);

    // Rear & side dike concrete walls (enclosing containment basin)
    const rearSlope = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(80, 4.9, 0.32)),
      concreteMat
    );
    rearSlope.position.set(0, -1.65, -36);
    rearSlope.rotation.x = -0.82;
    rearSlope.receiveShadow = true;
    envGroup.add(rearSlope);

    const rightSlope = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.32, 4.9, 36)),
      concreteMat
    );
    rightSlope.position.set(17.5, -1.65, -18.5);
    rightSlope.rotation.z = -0.82;
    rightSlope.receiveShadow = true;
    envGroup.add(rightSlope);

    // Far terrain ground outside rear dike (never floating void!)
    const farGround = new THREE.Mesh(
      trackGeo(new THREE.PlaneGeometry(180, 140)),
      grassMat
    );
    farGround.rotation.x = -Math.PI / 2;
    farGround.position.set(0, -0.15, -72);
    farGround.receiveShadow = true;
    envGroup.add(farGround);

    // Subtle mountain ridge silhouette (Guatire / El Ávila background)
    const ridgeGeo = trackGeo(new THREE.ConeGeometry(34, 15, 7));
    const ridgeMat = new THREE.MeshStandardMaterial({
      color: '#5f7668',
      roughness: 1,
      metalness: 0,
    });
    allMaterials.push(ridgeMat);
    const peaks: Array<[number, number, number, number]> = [
      [-28, 4.5, -76, 1.35],
      [6, 6.2, -82, 1.55],
      [38, 5.0, -78, 1.25],
    ];
    peaks.forEach(([px, py, pz, sc]) => {
      const pk = new THREE.Mesh(ridgeGeo, ridgeMat);
      pk.position.set(px, py, pz);
      pk.scale.set(sc * 1.3, sc * 0.72, sc * 0.7);
      envGroup.add(pk);
    });

    // Two distant white-dome storage spheres visible behind right dike in field photos
    const sphereCoords: Array<[number, number]> = [
      [11.5, -42],
      [22.5, -39],
    ];
    sphereCoords.forEach(([sx, sz]) => {
      const sg = new THREE.Group();
      sg.position.set(sx, 2.2, sz);
      const dome = new THREE.Mesh(
        trackGeo(new THREE.SphereGeometry(3.8, 28, 20)),
        sphereMat
      );
      sg.add(dome);
      for (let i = 0; i < 6; i++) {
        const ang = (i / 6) * Math.PI * 2;
        const leg = new THREE.Mesh(
          trackGeo(new THREE.CylinderGeometry(0.16, 0.16, 4.2, 8)),
          galvMat
        );
        leg.position.set(Math.cos(ang) * 3.4, -2.1, Math.sin(ang) * 3.4);
        sg.add(leg);
      }
      envGroup.add(sg);
    });

    scene.add(envGroup);

    // === 2. TANK T-23-01 (Inside Dike, blue bottom band, vertical rust, spiral stair, handrail) ===
    const tankGroup = new THREE.Group();
    const tankX = -7.0;
    const tankZ = -18.2;
    const tankR = 9.2; // Scaled proportionally for great visual framing with manifold
    const tankH = 9.8;
    tankGroup.position.set(tankX, floorY, tankZ);

    // Concrete ringwall foundation pad
    const ringPad = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(tankR + 0.85, tankR + 1.0, 0.18, 48)),
      concreteMat
    );
    ringPad.position.set(0, 0.09, 0);
    tankGroup.add(ringPad);

    // Cylindrical steel shell with weathered vertical rust + blue bottom band
    const shell = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(tankR, tankR, tankH, 56, 1, false)),
      tankShellMat
    );
    shell.position.set(0, tankH / 2 + 0.12, 0);
    shell.rotation.y = 0.25;
    tankGroup.add(shell);

    // Slight conical roof
    const roof = new THREE.Mesh(
      trackGeo(new THREE.ConeGeometry(tankR + 0.08, 1.35, 48)),
      tankShellMat
    );
    roof.position.set(0, tankH + 0.76, 0);
    tankGroup.add(roof);

    // Top perimeter guardrail
    const railMat = new THREE.MeshStandardMaterial({
      color: '#2c4f78',
      roughness: 0.55,
      metalness: 0.65,
    });
    allMaterials.push(railMat);
    const railTop = new THREE.Mesh(
      trackGeo(new THREE.TorusGeometry(tankR - 0.1, 0.055, 8, 64)),
      railMat
    );
    railTop.rotation.x = Math.PI / 2;
    railTop.position.set(0, tankH + 1.12, 0);
    tankGroup.add(railTop);
    const railMid = railTop.clone();
    railMid.position.y = tankH + 0.65;
    tankGroup.add(railMid);
    for (let i = 0; i < 36; i++) {
      const ang = (i / 36) * Math.PI * 2;
      const post = new THREE.Mesh(
        trackGeo(new THREE.CylinderGeometry(0.035, 0.035, 1.1, 6)),
        railMat
      );
      post.position.set(
        Math.cos(ang) * (tankR - 0.1),
        tankH + 0.65,
        Math.sin(ang) * (tankR - 0.1)
      );
      tankGroup.add(post);
    }

    // External spiral staircase wrapping up the left-front side
    const stairSteps = 28;
    const stairMat = new THREE.MeshStandardMaterial({
      color: '#9c927d',
      roughness: 0.72,
      metalness: 0.52,
    });
    allMaterials.push(stairMat);
    for (let i = 0; i < stairSteps; i++) {
      const t = i / (stairSteps - 1);
      const ang = Math.PI * 0.92 - t * 0.62;
      const sy = 0.6 + t * (tankH - 0.4);
      const tread = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(0.95, 0.06, 0.36)),
        stairMat
      );
      tread.position.set(
        Math.cos(ang) * (tankR + 0.48),
        sy,
        Math.sin(ang) * (tankR + 0.48)
      );
      tread.rotation.y = -ang;
      tankGroup.add(tread);

      const post = new THREE.Mesh(
        trackGeo(new THREE.CylinderGeometry(0.025, 0.025, 0.95, 6)),
        railMat
      );
      post.position.set(
        Math.cos(ang) * (tankR + 0.92),
        sy + 0.48,
        Math.sin(ang) * (tankR + 0.92)
      );
      tankGroup.add(post);
    }

    // Vertical central instrumentation/foam pipe on front shell
    const shellRiser = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.075, 0.075, tankH, 12)),
      galvMat
    );
    shellRiser.position.set(2.2, tankH / 2 + 0.2, tankR - 0.1);
    tankGroup.add(shellRiser);

    // Lower shell manway (visible in photo IMG_20261223_103652_015)
    const manway = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.45, 0.45, 0.65, 24)),
      new THREE.MeshStandardMaterial({ color: '#1f2326', roughness: 0.7, metalness: 0.6 })
    );
    manway.rotation.x = Math.PI / 2;
    manway.position.set(-0.6, 0.95, tankR + 0.15);
    tankGroup.add(manway);
    allMaterials.push(manway.material as THREE.Material);

    const manwayCollar = new THREE.Mesh(
      trackGeo(new THREE.TorusGeometry(0.48, 0.07, 10, 24)),
      valveCreamMat
    );
    manwayCollar.position.set(-0.6, 0.95, tankR + 0.42);
    tankGroup.add(manwayCollar);

    // Lower flanged inlet stub on right tank base connecting to sloped fire line
    const baseLine = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.14, 0.14, 2.2, 16)),
      pipeRustMat
    );
    baseLine.rotation.z = Math.PI / 2;
    baseLine.position.set(tankR + 0.8, 0.42, 3.2);
    tankGroup.add(baseLine);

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
      trackGeo(new THREE.CylinderGeometry(0.165, 0.165, 0.85, 24)),
      pipeRustMat
    );
    riserPipe.position.set(inletX, 0.36, 0);
    riserGroup.add(riserPipe);
    // Small sloped auxiliary pipe behind riser (visible in photo IMG_20261223_103702_202)
    const auxSloped = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.065, 0.065, 3.4, 14)),
      pipeRustMat
    );
    auxSloped.position.set(inletX - 0.15, 0.18, -0.9);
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
      trackGeo(new THREE.CylinderGeometry(0.145, 0.145, 0.54, 24)),
      pipeRustMat
    );
    teeVert.position.set(inletX, 1.48, 0);
    teeGroup.add(teeVert);

    const teeHoriz = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.145, 0.145, 2.32, 24)),
      pipeRustMat
    );
    teeHoriz.rotation.z = Math.PI / 2;
    teeHoriz.position.set(inletX + 0.62, mainPipeY, 0);
    teeGroup.add(teeHoriz);

    // Left tee flange into reducer / V-86
    addFlange(teeGroup, 0.24, 0.045, 8, [inletX - 0.52, mainPipeY, 0], [0, 0, Math.PI / 2]);
    // Bolted flange before left header
    addFlange(teeGroup, 0.25, 0.045, 8, [leftHeaderX - 0.56, mainPipeY, 0], [0, 0, Math.PI / 2]);
    addFlange(teeGroup, 0.25, 0.045, 8, [leftHeaderX - 0.5, mainPipeY, 0], [0, 0, Math.PI / 2]);
    // Concentric reducer into left header
    const redIn = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.22, 0.145, 0.44, 24)),
      pipeRustMat
    );
    redIn.rotation.z = -Math.PI / 2;
    redIn.position.set(leftHeaderX - 0.28, mainPipeY, 0);
    teeGroup.add(redIn);
    registerComponent('tee-inlet', teeGroup);

    // 3.4 Extreme Left Valve V-86 with reducer & chained blind cap
    const v86Group = new THREE.Group();
    const redV86 = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.145, 0.075, 0.34, 20)),
      pipeRustMat
    );
    redV86.rotation.z = Math.PI / 2;
    redV86.position.set(inletX - 0.72, mainPipeY, 0);
    v86Group.add(redV86);

    addFlange(v86Group, 0.24, 0.045, 8, [inletX - 0.58, mainPipeY, 0], [0, 0, Math.PI / 2]);
    addFlange(v86Group, 0.18, 0.04, 8, [inletX - 0.92, mainPipeY, 0], [0, 0, Math.PI / 2]);

    const v86Body = buildSmallDrainValve(1.22, false);
    v86Body.position.set(inletX - 1.16, mainPipeY, 0);
    v86Body.rotation.z = Math.PI / 2;
    v86Body.rotation.y = Math.PI / 2;
    v86Group.add(v86Body);

    // End cap + small hanging chain arc
    const endCap = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.068, 0.068, 0.06, 16)),
      bronzeValveMat
    );
    endCap.rotation.z = Math.PI / 2;
    endCap.position.set(inletX - 1.32, mainPipeY, 0);
    v86Group.add(endCap);

    const chainCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(inletX - 1.32, mainPipeY - 0.05, 0),
      new THREE.Vector3(inletX - 1.24, mainPipeY - 0.18, 0.02),
      new THREE.Vector3(inletX - 1.16, mainPipeY - 0.08, 0),
    ]);
    const chain = new THREE.Mesh(
      trackGeo(new THREE.TubeGeometry(chainCurve, 12, 0.008, 6, false)),
      boltSteelMat
    );
    v86Group.add(chain);
    registerComponent('valve-v86', v86Group);

    // 3.5 Left Support Pedestal (SOP-01)
    const sop1 = buildPipeSupport(-2.42, mainPipeY - 0.145, 0.148, false);
    registerComponent('support-left', sop1);

    // 3.6 Left Vertical Collector Header (CAB-01) + Top ellipsoidal cap + tie-bars
    const cab1Group = new THREE.Group();
    const hdrRadius = 0.21;
    const hdrBody = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(hdrRadius, hdrRadius, 1.56, 28)),
      pipeRustMat
    );
    hdrBody.position.set(leftHeaderX, 1.62, 0);
    cab1Group.add(hdrBody);

    const hdrTopCap = new THREE.Mesh(
      trackGeo(new THREE.SphereGeometry(hdrRadius, 24, 16, 0, Math.PI * 2, 0, Math.PI / 2)),
      pipeRustMat
    );
    hdrTopCap.scale.set(1, 0.65, 1);
    hdrTopCap.position.set(leftHeaderX, 2.4, 0);
    cab1Group.add(hdrTopCap);

    const hdrBotCap = new THREE.Mesh(
      trackGeo(
        new THREE.SphereGeometry(hdrRadius, 24, 16, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2)
      ),
      pipeRustMat
    );
    hdrBotCap.scale.set(1, 0.62, 1);
    hdrBotCap.position.set(leftHeaderX, 0.84, 0);
    cab1Group.add(hdrBotCap);

    // Upper & Lower welded structural tie-bars spanning between both vertical headers
    const tieLen = rightHeaderX - leftHeaderX - hdrRadius * 1.6;
    const tieUpper = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(tieLen, 0.055, 0.055)),
      pipeRustMat
    );
    tieUpper.position.set((leftHeaderX + rightHeaderX) / 2, 2.38, 0);
    cab1Group.add(tieUpper);

    const tieLower = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(tieLen, 0.055, 0.055)),
      pipeRustMat
    );
    tieLower.position.set((leftHeaderX + rightHeaderX) / 2, 0.88, 0);
    cab1Group.add(tieLower);
    registerComponent('header-left', cab1Group);

    // Bottom drain valve on left header (DRN-01)
    const drn1Group = new THREE.Group();
    const drn1Stem = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.032, 0.032, 0.24, 10)),
      pipeRustMat
    );
    drn1Stem.position.set(leftHeaderX, 0.62, 0);
    drn1Group.add(drn1Stem);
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
      // Stub out of left header → Gate Valve
      const vGroup = new THREE.Group();
      const stubL = new THREE.Mesh(
        trackGeo(new THREE.CylinderGeometry(0.11, 0.11, 0.56, 20)),
        pipeRustMat
      );
      stubL.rotation.z = Math.PI / 2;
      stubL.position.set(leftHeaderX + 0.34, y, 0);
      vGroup.add(stubL);

      const gv = buildGateValve(0.95, valveCreamMat, true);
      gv.position.set(-0.22, y, 0);
      vGroup.add(gv);
      registerComponent(valveId, vGroup);

      // Spool with Pressure Gauge (PI) + metal ID plate
      const piGroup = new THREE.Group();
      const spool = new THREE.Mesh(
        trackGeo(new THREE.CylinderGeometry(0.11, 0.11, 0.94, 20)),
        pipeRustMat
      );
      spool.rotation.z = Math.PI / 2;
      spool.position.set(0.47, y, 0);
      piGroup.add(spool);

      const gaugeAssy = buildPressureGaugeAndTag(isAngledTag);
      gaugeAssy.position.set(0.32, y, 0);
      piGroup.add(gaugeAssy);
      registerComponent(piId, piGroup);

      // ANACO Swing Check Valve → stub into right header
      const ckGroup = new THREE.Group();
      const ck = buildAnacoCheckValve(1.06);
      ck.position.set(1.28, y, 0);
      ckGroup.add(ck);

      const stubR = new THREE.Mesh(
        trackGeo(new THREE.CylinderGeometry(0.118, 0.118, 0.62, 20)),
        pipeRustMat
      );
      stubR.rotation.z = Math.PI / 2;
      stubR.position.set(1.88, y, 0);
      ckGroup.add(stubR);
      registerComponent(checkId, ckGroup);
    }

    buildBranch(upperBranchY, 'valve-branch-upper', 'pi-upper', 'check-upper', false);
    buildBranch(lowerBranchY, 'valve-branch-lower', 'pi-lower', 'check-lower', true);

    // 3.8 Right Vertical Collector Header (CAB-02) + Top cap + Bottom Drain Valve
    const cab2Group = new THREE.Group();
    const hdr2Body = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(hdrRadius, hdrRadius, 1.56, 28)),
      pipeRustMat
    );
    hdr2Body.position.set(rightHeaderX, 1.62, 0);
    cab2Group.add(hdr2Body);

    const hdr2Top = hdrTopCap.clone();
    hdr2Top.position.set(rightHeaderX, 2.4, 0);
    cab2Group.add(hdr2Top);

    const hdr2Bot = hdrBotCap.clone();
    hdr2Bot.position.set(rightHeaderX, 0.84, 0);
    cab2Group.add(hdr2Bot);

    // Bottom drain DRN-02
    const drn2Stem = drn1Stem.clone();
    drn2Stem.position.set(rightHeaderX, 0.62, 0);
    cab2Group.add(drn2Stem);
    const drn2Valve = buildSmallDrainValve(0.75, false);
    drn2Valve.position.set(rightHeaderX, 0.44, 0);
    drn2Valve.rotation.x = Math.PI;
    cab2Group.add(drn2Valve);

    // Reducer exiting right header + twin bolted flange
    const redOut = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.145, 0.22, 0.42, 24)),
      pipeRustMat
    );
    redOut.rotation.z = -Math.PI / 2;
    redOut.position.set(rightHeaderX + 0.28, mainPipeY, 0);
    cab2Group.add(redOut);
    addFlange(cab2Group, 0.25, 0.045, 8, [rightHeaderX + 0.5, mainPipeY, 0], [0, 0, Math.PI / 2]);
    addFlange(cab2Group, 0.25, 0.045, 8, [rightHeaderX + 0.56, mainPipeY, 0], [0, 0, Math.PI / 2]);
    registerComponent('header-right', cab2Group);

    // 3.9 Right Support Pedestal (SOP-02) with the small loose rock seen in photo
    const sop2 = buildPipeSupport(3.2, mainPipeY - 0.145, 0.148, true);
    registerComponent('support-right', sop2);

    // 3.10 Outgoing Horizontal Run + Exact U-Bend Drop Loop down the Dike Slope toward Tank T-23-01
    const elbowGroup = new THREE.Group();
    const outRunCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(rightHeaderX + 0.56, mainPipeY, 0),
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
      trackGeo(new THREE.TubeGeometry(outRunCurve, 72, 0.145, 18, false)),
      pipeRustMat
    );
    elbowGroup.add(outPipe);

    // Weld seam collars along the curved elbow & slope matching field close-up
    const weldT = [0.16, 0.28, 0.35, 0.42];
    weldT.forEach((t) => {
      const p = outRunCurve.getPointAt(t);
      const tan = outRunCurve.getTangentAt(t);
      const collar = new THREE.Mesh(
        trackGeo(new THREE.TorusGeometry(0.149, 0.012, 8, 20)),
        pipeRustMat
      );
      collar.position.copy(p);
      collar.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), tan);
      elbowGroup.add(collar);
    });

    // Thin vertical steel rebar support rods along concrete dike slope (visible in IMG_20261223_103644_891)
    const rebarT = [0.39, 0.46, 0.56];
    rebarT.forEach((t) => {
      const p = outRunCurve.getPointAt(t);
      const rodH = Math.max(0.45, Math.abs(p.y - (-0.8 - Math.abs(p.z) * 0.4)));
      const rod = new THREE.Mesh(
        trackGeo(new THREE.CylinderGeometry(0.016, 0.016, rodH, 8)),
        rebarMat
      );
      rod.position.set(p.x, p.y - rodH / 2 - 0.1, p.z);
      elbowGroup.add(rod);
    });
    registerComponent('elbow-dike-drop', elbowGroup);

    // 3.11 Auxiliary Yellow-Taped Vent/Sample Gate Valve (V-03) just before the 90° bend
    const v03Group = new THREE.Group();
    const v03 = buildSmallDrainValve(1.05, true);
    v03.position.set(4.82, mainPipeY + 0.02, 0.19);
    v03Group.add(v03);
    registerComponent('valve-vent-yellow', v03Group);

    // === 4. ANIMATED HYDRAULIC FLOW PARTICLES (Toggleable) ===
    const flowGroup = new THREE.Group();
    const flowPaths: Array<{ curve: THREE.CatmullRomCurve3; offset: number; speed: number }> = [];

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
      flowPaths.push({ curve, offset: 0, speed });
    };

    spawnArrows(inletCurve, 5, 0.34);
    spawnArrows(upperCurve, 5, 0.32);
    spawnArrows(lowerCurve, 5, 0.32);
    spawnArrows(outRunCurve, 11, 0.16);
    scene.add(flowGroup);

    // Pre-warm shaders on GPU devices
    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    // === Raycasting & Touch Tap Detection ===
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
        // Tap on empty space closes the spec card
        selectedIdRef.current = null;
        setSelectedSpec(null);
        onSelectRef.current?.(null);
        updateHighlightRef.current?.(null);
        requestRender();
      }
    };

    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('pointerup', onPointerUp);

    // Highlight selected component cleanly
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
      const scale = id === 'tank-t2301' ? 12 : 1.05;
      highlightRing.scale.setScalar(scale);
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

    // === Projected 2D Hotspot Label Sync (throttled cleanly) ===
    let lastLabelSync = 0;
    const syncProjectedLabels = (force = false) => {
      if (!showLabelsRef.current) return;
      const now = performance.now();
      if (!force && now - lastLabelSync < 60) return;
      lastLabelSync = now;
      const w = renderer.domElement.clientWidth || 1;
      const h = renderer.domElement.clientHeight || 1;

      const items = FIRE_PIPING_COMPONENTS.map((c) => {
        _projVec.set(c.worldPos[0], c.worldPos[1], c.worldPos[2]);
        _projVec.project(camera);
        const visible =
          _projVec.z >= -1 &&
          _projVec.z <= 1 &&
          _projVec.x >= -1.05 &&
          _projVec.x <= 1.05 &&
          _projVec.y >= -1.05 &&
          _projVec.y <= 1.05;
        return {
          id: c.id,
          callout: c.callout,
          tag: c.tag,
          x: (_projVec.x * 0.5 + 0.5) * w,
          y: (-_projVec.y * 0.5 + 0.5) * h,
          visible,
          severity: c.severity,
        };
      });
      setLabelPositions(items);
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
      syncProjectedLabels(false);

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

    // ResizeObserver for crisp mobile rotation & container resizes
    const ro = new ResizeObserver((entries) => {
      const rect = entries[0]?.contentRect;
      if (!rect || rect.width < 10 || rect.height < 10) return;
      camera.aspect = rect.width / rect.height;
      camera.updateProjectionMatrix();
      renderer.setSize(rect.width, rect.height);
      syncProjectedLabels(true);
      requestRender();
    });
    ro.observe(mount);

    // Initial render
    updateXray(xrayModeRef.current);
    updateFlowVis(showFlowRef.current);
    syncProjectedLabels(true);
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
        className={`relative w-full overflow-hidden rounded-xl border border-slate-300 bg-[#b6cce0] select-none ${
          isFullscreen
            ? 'h-screen rounded-none'
            : 'h-[52vh] min-h-[320px] sm:h-[58vh] sm:min-h-[400px] max-h-[680px]'
        } ${className}`}
      >
        {/* Dedicated WebGL Mount Container (isolated from React HUD overlays) */}
        <div ref={mountRef} className="h-full w-full" />

        {/* Top-Left Dismissible Minimal Spec Badge */}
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
                Arrastre para rotar · Pellizque para zoom · Toque un punto para ver detalle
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

        {/* Subtle number-free touch points (tap any point or 3D part to inspect specs) */}
        {showLabels && (
          <div className="pointer-events-none absolute inset-0 z-10 overflow-hidden">
            {labelPositions.map((lp) => {
              if (!lp.visible) return null;
              const isSel = selectedSpec?.id === lp.id;
              const dotBg = isSel
                ? 'bg-sky-500 ring-2 ring-white scale-125'
                : lp.severity === 'alta'
                  ? 'bg-red-600/85 ring-1 ring-white/90'
                  : lp.severity === 'media'
                    ? 'bg-amber-500/85 ring-1 ring-white/90'
                    : 'bg-slate-800/80 ring-1 ring-white/90';
              return (
                <button
                  key={lp.id}
                  type="button"
                  aria-label={`Ver especificaciones de ${lp.tag}`}
                  onClick={() => {
                    const found =
                      FIRE_PIPING_COMPONENTS.find((c) => c.id === lp.id) ?? null;
                    selectedIdRef.current = lp.id;
                    setSelectedSpec(found);
                    onSelectRef.current?.(found);
                    updateHighlightRef.current?.(lp.id);
                    triggerRenderRef.current?.();
                  }}
                  style={{
                    transform: `translate3d(${lp.x}px, ${lp.y}px, 0) translate(-50%, -50%)`,
                  }}
                  className={`pointer-events-auto absolute h-3.5 w-3.5 rounded-full shadow-md transition-transform hover:scale-125 ${dotBg}`}
                />
              );
            })}
          </div>
        )}

        {/* Only float the spec card inside the viewport when in fullscreen mode */}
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
                    onClick={() => setShowLabels((v) => !v)}
                    className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 text-[11px] font-semibold ${
                      showLabels
                        ? 'border-red-700 bg-red-50 text-red-800'
                        : 'border-slate-200 bg-white text-slate-600'
                    }`}
                  >
                    <Tag className="h-3 w-3" /> Puntos
                  </button>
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

      {/* Selected Component Specifications Card rendered cleanly BELOW the 3D scene (never covers the model!) */}
      {!isFullscreen && selectedSpec && (
        <div className="rounded-xl border border-slate-300 bg-white p-3.5 shadow-sm">
          {specCardContent}
        </div>
      )}
    </div>
  );
});

FirePiping3DViewer.displayName = 'FirePiping3DViewer';
