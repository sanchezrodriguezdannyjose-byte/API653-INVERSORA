import { useEffect, useRef, useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Layers,
  Maximize2,
  Minimize2,
  RotateCw,
  Ruler,
  Scissors,
  Sparkles,
  Sun,
} from 'lucide-react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { TankTechMetadata } from '../data/activitiesData';
import { useFullscreenState } from '../hooks/useFullscreenState';

interface TankThreeDViewerProps {
  tank: TankTechMetadata;
  fillPct?: number;
  onChangeFillPct?: (pct: number) => void;
  className?: string;
}

type CameraPresetId = 'iso' | 'front' | 'top' | 'detail';
type LightingModeId = 'estudio' | 'solar' | 'inspeccion' | 'nocturno';

interface LightingPresetSpec {
  label: string;
  bg: string;
  fog: string;
  hemiSky: string;
  hemiGround: string;
  hemiIntensity: number;
  keyColor: string;
  keyIntensity: number;
  rimColor: string;
  rimIntensity: number;
  accentColor: string;
  accentIntensity: number;
  exposure: number;
}

const LIGHTING_PRESETS: Record<LightingModeId, LightingPresetSpec> = {
  estudio: {
    label: 'Estudio',
    bg: '#0b1322',
    fog: '#0b1322',
    hemiSky: '#bae6fd',
    hemiGround: '#1e293b',
    hemiIntensity: 0.72,
    keyColor: '#fff7ed',
    keyIntensity: 2.05,
    rimColor: '#38bdf8',
    rimIntensity: 0.9,
    accentColor: '#38bdf8',
    accentIntensity: 1.6,
    exposure: 1.08,
  },
  solar: {
    label: 'Solar',
    bg: '#162844',
    fog: '#1e3a5f',
    hemiSky: '#e0f2fe',
    hemiGround: '#475569',
    hemiIntensity: 1.05,
    keyColor: '#ffedd5',
    keyIntensity: 2.75,
    rimColor: '#7dd3fc',
    rimIntensity: 0.65,
    accentColor: '#fbbf24',
    accentIntensity: 1.9,
    exposure: 1.18,
  },
  inspeccion: {
    label: 'Inspección',
    bg: '#0f172a',
    fog: '#0f172a',
    hemiSky: '#f8fafc',
    hemiGround: '#334155',
    hemiIntensity: 0.95,
    keyColor: '#f8fafc',
    keyIntensity: 2.25,
    rimColor: '#a5f3fc',
    rimIntensity: 1.25,
    accentColor: '#22d3ee',
    accentIntensity: 2.4,
    exposure: 1.16,
  },
  nocturno: {
    label: 'Nocturno',
    bg: '#030712',
    fog: '#030712',
    hemiSky: '#38bdf8',
    hemiGround: '#0f172a',
    hemiIntensity: 0.34,
    keyColor: '#93c5fd',
    keyIntensity: 1.1,
    rimColor: '#f59e0b',
    rimIntensity: 1.35,
    accentColor: '#38bdf8',
    accentIntensity: 3.1,
    exposure: 1.04,
  },
};

const LIGHTING_ORDER: LightingModeId[] = ['estudio', 'solar', 'inspeccion', 'nocturno'];

const _targetVec = new THREE.Vector3();
const _camGoalPos = new THREE.Vector3();
const _camGoalTarget = new THREE.Vector3();
const _dummyObj = new THREE.Object3D();
const _colBg = new THREE.Color();
const _colFog = new THREE.Color();
const _colHemiSky = new THREE.Color();
const _colHemiGround = new THREE.Color();
const _colKey = new THREE.Color();
const _colRim = new THREE.Color();
const _colAccent = new THREE.Color();

function probeSoftwareWebGL(): boolean {
  if (typeof document === 'undefined') return true;
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) ?? '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

function createWeldedShellTexture(
  tank: TankTechMetadata,
  maxAnisotropy: number
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    // Base painted industrial white-silver coating
    const grad = ctx.createLinearGradient(0, 0, 0, 512);
    grad.addColorStop(0, '#f1f5f9');
    grad.addColorStop(0.55, '#e2e8f0');
    grad.addColorStop(1, '#cbd5e1');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 1024, 512);

    // Subtle brushed/weathered steel plate variation
    const courseCount = tank.heightM > 10 ? 6 : 4;
    const courseH = 512 / courseCount;
    for (let r = 0; r < courseCount; r += 1) {
      const y = r * courseH;
      const platesPerCourse = 10;
      const plateW = 1024 / platesPerCourse;
      const stagger = (r % 2) * (plateW * 0.5);

      for (let c = -1; c <= platesPerCourse; c += 1) {
        const shade = ((r * 7 + c * 13) & 3) * 3;
        ctx.fillStyle = `rgba(148, 163, 184, ${0.03 + shade * 0.005})`;
        ctx.fillRect(c * plateW + stagger, y, plateW - 1, courseH - 1);

        // Vertical weld seam
        ctx.fillStyle = 'rgba(71, 85, 105, 0.38)';
        ctx.fillRect(c * plateW + stagger, y, 2, courseH);
      }

      // Horizontal circumferential weld bead
      ctx.fillStyle = 'rgba(51, 65, 85, 0.5)';
      ctx.fillRect(0, y, 1024, 2.5);
    }

    // Fuel service identification stripe near upper ring
    const stripeColor =
      tank.fuelType === 'Diésel'
        ? '#d97706'
        : tank.fuelType === 'Gasolina'
          ? '#059669'
          : '#475569';
    ctx.fillStyle = stripeColor;
    ctx.fillRect(0, 36, 1024, 18);

    // Stenciled tank ID & spec placard on opposite sides (front + back)
    [256, 768].forEach((cx) => {
      ctx.save();
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(cx - 115, 136, 230, 86);
      ctx.strokeStyle = stripeColor;
      ctx.lineWidth = 4;
      ctx.strokeRect(cx - 115, 136, 230, 86);

      ctx.fillStyle = '#f8fafc';
      ctx.font = 'bold 34px ui-monospace, SFMono-Regular, Menlo, monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(tank.displayCode, cx, 166);

      ctx.fillStyle = '#cbd5e1';
      ctx.font = 'bold 14px system-ui, sans-serif';
      ctx.fillText(
        `${tank.fuelType.toUpperCase()} · ${tank.diameterM}m × ${tank.heightM}m`,
        cx,
        200
      );
      ctx.restore();
    });
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.ClampToEdgeWrapping;
  texture.anisotropy = Math.max(1, Math.min(8, maxAnisotropy));
  texture.needsUpdate = true;
  return texture;
}

function createConcreteTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#64748b';
    ctx.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 1800; i += 1) {
      const x = (i * 73) % 256;
      const y = (i * 137) % 256;
      const v = 90 + ((i * 29) % 55);
      ctx.fillStyle = `rgb(${v},${v + 4},${v + 10})`;
      ctx.fillRect(x, y, 2, 2);
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(4, 4);
  tex.anisotropy = Math.max(1, Math.min(8, maxAnisotropy));
  tex.needsUpdate = true;
  return tex;
}

function createDimensionSprite(
  label: string,
  accentColor: string,
  maxAnisotropy: number
): THREE.Sprite {
  const canvas = document.createElement('canvas');
  canvas.width = 420;
  canvas.height = 96;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = 'rgba(15, 23, 42, 0.92)';
    ctx.beginPath();
    ctx.roundRect(6, 6, 408, 84, 14);
    ctx.fill();
    ctx.strokeStyle = accentColor;
    ctx.lineWidth = 4;
    ctx.stroke();

    ctx.fillStyle = '#f8fafc';
    ctx.font = 'bold 30px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, 210, 49);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = Math.max(1, Math.min(8, maxAnisotropy));
  const mat = new THREE.SpriteMaterial({
    map: texture,
    transparent: true,
    depthTest: false,
    depthWrite: false,
  });
  const sprite = new THREE.Sprite(mat);
  sprite.renderOrder = 20;
  return sprite;
}

function createContactShadowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createRadialGradient(128, 128, 22, 128, 128, 126);
    grad.addColorStop(0, 'rgba(2, 6, 23, 0.65)');
    grad.addColorStop(0.65, 'rgba(2, 6, 23, 0.28)');
    grad.addColorStop(1, 'rgba(2, 6, 23, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 256, 256);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function disposeObject3DTree(root: THREE.Object3D): void {
  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (mesh.geometry) {
      mesh.geometry.dispose();
    }
    const rawMat = (obj as { material?: THREE.Material | THREE.Material[] }).material;
    if (rawMat) {
      const mats = Array.isArray(rawMat) ? rawMat : [rawMat];
      mats.forEach((m) => {
        const record = m as unknown as Record<string, unknown>;
        ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'aoMap'].forEach((prop) => {
          const tex = record[prop];
          if (tex && tex instanceof THREE.Texture) {
            tex.dispose();
          }
        });
        m.dispose();
      });
    }
  });
}

export function TankThreeDViewer({
  tank,
  fillPct: externalFillPct,
  onChangeFillPct,
  className = '',
}: TankThreeDViewerProps) {
  const rootRef = useRef<HTMLDivElement | null>(null);
  const mountRef = useRef<HTMLDivElement | null>(null);
  const { isFullscreen, toggleFullscreen } = useFullscreenState(rootRef);

  const [internalFillPct, setInternalFillPct] = useState<number>(68);
  const [cutawayMode, setCutawayMode] = useState<boolean>(false);
  const [explodedView, setExplodedView] = useState<boolean>(false);
  const [showDimensions, setShowDimensions] = useState<boolean>(true);
  const [autoRotate, setAutoRotate] = useState<boolean>(true);
  const [dynamicLighting, setDynamicLighting] = useState<boolean>(true);
  const [lightingMode, setLightingMode] = useState<LightingModeId>('estudio');
  const [activePreset, setActivePreset] = useState<CameraPresetId>('iso');
  const [hudExpanded, setHudExpanded] = useState<boolean>(true);
  const [webglLost, setWebglLost] = useState<boolean>(false);
  const [isSoftGl, setIsSoftGl] = useState<boolean>(false);

  const fillPct = externalFillPct ?? internalFillPct;
  const setFillPct = (val: number) => {
    const clamped = Math.max(5, Math.min(100, Math.round(val)));
    if (onChangeFillPct) onChangeFillPct(clamped);
    else setInternalFillPct(clamped);
  };

  const uiStateRef = useRef({
    cutawayMode: false,
    showDimensions: true,
    explodedView: false,
    autoRotate: true,
    dynamicLighting: true,
    lightingMode: 'estudio' as LightingModeId,
    fillPct: 68,
  });

  const sceneControllerRef = useRef<{
    applyPreset: (preset: CameraPresetId) => void;
    requestRender: () => void;
    syncVisibility: () => void;
  } | null>(null);

  useEffect(() => {
    uiStateRef.current.cutawayMode = cutawayMode;
    uiStateRef.current.explodedView = explodedView;
    uiStateRef.current.showDimensions = showDimensions;
    uiStateRef.current.autoRotate = autoRotate;
    uiStateRef.current.dynamicLighting = dynamicLighting;
    uiStateRef.current.lightingMode = lightingMode;
    uiStateRef.current.fillPct = fillPct;
    sceneControllerRef.current?.syncVisibility();
  }, [cutawayMode, explodedView, showDimensions, autoRotate, dynamicLighting, lightingMode, fillPct]);

  // Build Three.js scene whenever the selected tank changes
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = probeSoftwareWebGL();
    setIsSoftGl(isSoftwareGl);
    setWebglLost(false);
    const width = Math.max(container.clientWidth, 320);
    const height = Math.max(container.clientHeight, 320);

    const R = tank.radiusM;
    const H = tank.heightM;
    const isFloating = tank.roofType === 'Flotante';
    const maxDim = Math.max(R * 2, H);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#0b1322');
    scene.fog = new THREE.FogExp2('#0b1322', 0.0028);

    const camera = new THREE.PerspectiveCamera(40, width / height, 0.25, maxDim * 22);

    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      powerPreference: 'high-performance',
      preserveDrawingBuffer: true,
    });
    renderer.setSize(width, height);
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';

    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const onContextLost = (e: Event) => {
      e.preventDefault();
      setWebglLost(true);
    };
    const onContextRestored = () => {
      setWebglLost(false);
      requestRender();
    };
    renderer.domElement.addEventListener('webglcontextlost', onContextLost);
    renderer.domElement.addEventListener('webglcontextrestored', onContextRestored);

    const maxAnisotropy = renderer.capabilities.getMaxAnisotropy();

    // Studio environment reflection for realistic brushed steel & aluminum
    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const roomEnv = new RoomEnvironment();
    const envTarget = pmremGenerator.fromScene(roomEnv, 0.04);
    scene.environment = envTarget.texture;
    roomEnv.dispose();
    pmremGenerator.dispose();

    // Studio 3-point lighting + warm/cool contrast
    const hemiLight = new THREE.HemisphereLight('#bae6fd', '#1e293b', 0.72);
    hemiLight.position.set(0, H * 3, 0);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight('#fff7ed', 2.0);
    keyLight.position.set(R * 2.2, H * 2.6, R * 1.9);
    keyLight.castShadow = !isSoftwareGl;
    keyLight.shadow.mapSize.width = 1024;
    keyLight.shadow.mapSize.height = 1024;
    const shadowBound = R * 1.8;
    keyLight.shadow.camera.left = -shadowBound;
    keyLight.shadow.camera.right = shadowBound;
    keyLight.shadow.camera.top = shadowBound;
    keyLight.shadow.camera.bottom = -shadowBound;
    keyLight.shadow.camera.near = 1;
    keyLight.shadow.camera.far = maxDim * 8;
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.02;
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight('#38bdf8', 0.9);
    rimLight.position.set(-R * 2.4, H * 1.6, -R * 2.0);
    scene.add(rimLight);

    // Dynamic orbiting specular accent light for metallic seams, roof & stairs
    const accentOrbitLight = new THREE.PointLight('#38bdf8', 1.6, maxDim * 6, 1.35);
    accentOrbitLight.position.set(R * 1.8, H * 0.85, R * 1.4);
    scene.add(accentOrbitLight);

    // Secondary warm low fill light opposite the sweeping accent
    const warmBounceLight = new THREE.PointLight('#f59e0b', 0.95, maxDim * 4.5, 1.6);
    warmBounceLight.position.set(-R * 1.6, H * 0.45, R * 1.2);
    scene.add(warmBounceLight);

    // Ground CAD Grid & Contact Shadow Plane
    const gridRadius = Math.max(24, R * 2.4);
    const groundGeo = new THREE.CircleGeometry(gridRadius, 64);
    const groundMat = new THREE.MeshStandardMaterial({
      color: '#0f172a',
      roughness: 0.92,
      metalness: 0.08,
    });
    const groundMesh = new THREE.Mesh(groundGeo, groundMat);
    groundMesh.rotation.x = -Math.PI / 2;
    groundMesh.position.y = -0.04;
    groundMesh.receiveShadow = true;
    scene.add(groundMesh);

    const gridHelper = new THREE.GridHelper(
      Math.ceil(gridRadius * 1.9),
      28,
      '#1e3a8a',
      '#1e293b'
    );
    gridHelper.position.y = -0.015;
    scene.add(gridHelper);

    const contactShadowTex = createContactShadowTexture();
    const contactShadowGeo = new THREE.PlaneGeometry(R * 2.75, R * 2.75);
    const contactShadowMat = new THREE.MeshBasicMaterial({
      map: contactShadowTex,
      transparent: true,
      depthWrite: false,
      opacity: 0.55,
    });
    const contactShadow = new THREE.Mesh(contactShadowGeo, contactShadowMat);
    contactShadow.rotation.x = -Math.PI / 2;
    contactShadow.position.y = 0.005;
    scene.add(contactShadow);

    // Subtle CAD radial calibration ring around foundation perimeter
    const calibRingMat = new THREE.MeshBasicMaterial({
      color: tank.fuelType === 'Diésel' ? '#f59e0b' : tank.fuelType === 'Gasolina' ? '#10b981' : '#38bdf8',
      transparent: true,
      opacity: 0.35,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    const calibRing = new THREE.Mesh(
      new THREE.RingGeometry(R + Math.max(0.85, R * 0.08), R + Math.max(1.02, R * 0.095), 72),
      calibRingMat
    );
    calibRing.rotation.x = -Math.PI / 2;
    calibRing.position.y = 0.012;
    scene.add(calibRing);

    // Master Tank Assembly (Composite Multi-Part THREE.Group)
    const tankGroup = new THREE.Group();
    scene.add(tankGroup);

    // Shared PBR Materials (varied roughness & metalness across neighboring parts)
    const concreteTex = createConcreteTexture(maxAnisotropy);
    const concreteMat = new THREE.MeshStandardMaterial({
      map: concreteTex,
      roughness: 0.94,
      metalness: 0.03,
    });

    const shellTex = createWeldedShellTexture(tank, maxAnisotropy);
    const fullShellMat = new THREE.MeshStandardMaterial({
      map: shellTex,
      roughness: 0.38,
      metalness: 0.52,
      side: THREE.DoubleSide,
    });
    const cutawayShellMat = new THREE.MeshStandardMaterial({
      map: shellTex,
      roughness: 0.38,
      metalness: 0.52,
      side: THREE.DoubleSide,
    });

    const darkSteelMat = new THREE.MeshStandardMaterial({
      color: '#334155',
      roughness: 0.28,
      metalness: 0.85,
    });

    const brushedAluminumMat = new THREE.MeshStandardMaterial({
      color: '#cbd5e1',
      roughness: 0.22,
      metalness: 0.88,
    });

    const safetyYellowMat = new THREE.MeshStandardMaterial({
      color: '#eab308',
      roughness: 0.36,
      metalness: 0.38,
    });

    const valveAccentMat = new THREE.MeshStandardMaterial({
      color: '#dc2626',
      roughness: 0.35,
      metalness: 0.48,
    });

    const fluidHex =
      tank.fuelType === 'Diésel'
        ? '#f59e0b'
        : tank.fuelType === 'Gasolina'
          ? '#10b981'
          : '#64748b';
    const fluidMat = new THREE.MeshPhysicalMaterial({
      color: fluidHex,
      roughness: 0.14,
      metalness: 0.08,
      clearcoat: 0.8,
      transparent: true,
      opacity: 0.78,
    });

    // 1. Concrete Foundation Ringwall & Anchor Bolts (Bottom-center pivot y=0)
    const baseGroup = new THREE.Group();
    const ringWallH = Math.max(0.32, H * 0.025);
    const ringWall = new THREE.Mesh(
      new THREE.CylinderGeometry(R + Math.max(0.45, R * 0.035), R + Math.max(0.65, R * 0.05), ringWallH, 64),
      concreteMat
    );
    ringWall.position.y = ringWallH * 0.5;
    ringWall.castShadow = true;
    ringWall.receiveShadow = true;
    baseGroup.add(ringWall);

    // Annular Bottom Plate Sketch Ring
    const bottomPlate = new THREE.Mesh(
      new THREE.CylinderGeometry(R + 0.14, R + 0.14, 0.06, 64),
      darkSteelMat
    );
    bottomPlate.position.y = ringWallH + 0.03;
    baseGroup.add(bottomPlate);

    // Instanced Anchor Bolts around chime (> 20 instances -> InstancedMesh)
    const boltCount = Math.max(24, Math.min(48, Math.round(R * 2.2)));
    const boltGeo = new THREE.CylinderGeometry(0.08, 0.08, 0.22, 8);
    const boltsInstanced = new THREE.InstancedMesh(boltGeo, brushedAluminumMat, boltCount);
    const boltRadius = R + 0.09;
    for (let i = 0; i < boltCount; i += 1) {
      const ang = (i / boltCount) * Math.PI * 2;
      _dummyObj.position.set(
        Math.cos(ang) * boltRadius,
        ringWallH + 0.11,
        Math.sin(ang) * boltRadius
      );
      _dummyObj.rotation.set(0, -ang, 0);
      _dummyObj.scale.set(1, 1, 1);
      _dummyObj.updateMatrix();
      boltsInstanced.setMatrixAt(i, _dummyObj.matrix);
    }
    boltsInstanced.instanceMatrix.needsUpdate = true;
    boltsInstanced.computeBoundingSphere();
    baseGroup.add(boltsInstanced);
    tankGroup.add(baseGroup);

    const shellBaseY = ringWallH + 0.06;

    // 2. Shell Wall (Full cylinder & 240-deg cutaway cylinder)
    const shellGroup = new THREE.Group();
    shellGroup.position.y = shellBaseY;

    const fullShellMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(R, R, H, 64, 1, true),
      fullShellMat
    );
    fullShellMesh.position.y = H * 0.5;
    fullShellMesh.castShadow = true;
    fullShellMesh.receiveShadow = true;
    shellGroup.add(fullShellMesh);

    const cutShellMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(R, R, H, 56, 1, true, Math.PI * 0.45, Math.PI * 1.45),
      cutawayShellMat
    );
    cutShellMesh.position.y = H * 0.5;
    cutShellMesh.castShadow = true;
    cutShellMesh.receiveShadow = true;
    cutShellMesh.visible = false;
    shellGroup.add(cutShellMesh);

    // Top Curb Angle & Wind Girder (Anillo Atiesador)
    const topGirder = new THREE.Mesh(
      new THREE.TorusGeometry(R + 0.08, Math.max(0.09, R * 0.012), 12, 64),
      darkSteelMat
    );
    topGirder.rotation.x = Math.PI / 2;
    topGirder.position.y = H;
    shellGroup.add(topGirder);

    if (isFloating) {
      const windGirder = new THREE.Mesh(
        new THREE.TorusGeometry(R + 0.22, Math.max(0.11, R * 0.015), 10, 64),
        darkSteelMat
      );
      windGirder.rotation.x = Math.PI / 2;
      windGirder.position.y = H * 0.84;
      shellGroup.add(windGirder);
    }

    // 3. Spiral Staircase & Top Gauger Platform
    const stairSteps = Math.max(18, Math.round(H * 2.2));
    const stairOffset = R + Math.max(0.45, R * 0.032);
    const stairTreadGeo = new THREE.BoxGeometry(Math.max(0.55, R * 0.04), 0.06, Math.max(0.28, R * 0.022));
    const treadsMesh = new THREE.InstancedMesh(stairTreadGeo, darkSteelMat, stairSteps);
    const postGeo = new THREE.CylinderGeometry(0.035, 0.035, Math.max(0.75, H * 0.06), 6);
    const postsMesh = new THREE.InstancedMesh(postGeo, safetyYellowMat, stairSteps);

    const railCurvePts: THREE.Vector3[] = [];
    for (let i = 0; i < stairSteps; i += 1) {
      const t = i / (stairSteps - 1);
      const ang = -Math.PI * 0.38 + t * Math.PI * 0.72;
      const sy = t * (H - 0.3) + 0.25;
      const sx = Math.cos(ang) * stairOffset;
      const sz = Math.sin(ang) * stairOffset;

      _dummyObj.position.set(sx, sy, sz);
      _dummyObj.rotation.set(0, -ang, 0);
      _dummyObj.scale.set(1, 1, 1);
      _dummyObj.updateMatrix();
      treadsMesh.setMatrixAt(i, _dummyObj.matrix);

      const postRx = Math.cos(ang) * (stairOffset + Math.max(0.26, R * 0.018));
      const postRz = Math.sin(ang) * (stairOffset + Math.max(0.26, R * 0.018));
      _dummyObj.position.set(postRx, sy + Math.max(0.38, H * 0.03), postRz);
      _dummyObj.rotation.set(0, 0, 0);
      _dummyObj.updateMatrix();
      postsMesh.setMatrixAt(i, _dummyObj.matrix);

      railCurvePts.push(
        new THREE.Vector3(postRx, sy + Math.max(0.72, H * 0.056), postRz)
      );
    }
    treadsMesh.instanceMatrix.needsUpdate = true;
    treadsMesh.computeBoundingSphere();
    postsMesh.instanceMatrix.needsUpdate = true;
    postsMesh.computeBoundingSphere();
    shellGroup.add(treadsMesh);
    shellGroup.add(postsMesh);

    if (railCurvePts.length >= 2) {
      const railCurve = new THREE.CatmullRomCurve3(railCurvePts);
      const railGeo = new THREE.TubeGeometry(railCurve, 40, Math.max(0.035, R * 0.003), 8, false);
      const railMesh = new THREE.Mesh(railGeo, safetyYellowMat);
      shellGroup.add(railMesh);
    }

    // 4. Shell Manways, Valves & Suction/Discharge Piping Manifold
    const nozzleGroup = new THREE.Group();
    const nozzleScale = Math.max(0.55, R * 0.065);
    const manwayBody = new THREE.Mesh(
      new THREE.CylinderGeometry(nozzleScale * 0.65, nozzleScale * 0.65, R * 0.14, 24),
      darkSteelMat
    );
    manwayBody.rotation.z = Math.PI / 2;
    manwayBody.position.set(R + R * 0.03, Math.max(1.0, H * 0.09), 0);
    nozzleGroup.add(manwayBody);

    const manwayFlange = new THREE.Mesh(
      new THREE.CylinderGeometry(nozzleScale * 0.85, nozzleScale * 0.85, 0.14, 24),
      brushedAluminumMat
    );
    manwayFlange.rotation.z = Math.PI / 2;
    manwayFlange.position.set(R + R * 0.1, Math.max(1.0, H * 0.09), 0);
    nozzleGroup.add(manwayFlange);

    // Suction Pipe + Gate Valve Handwheel
    const pipeCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, Math.max(0.85, H * 0.075), R * 0.96),
      new THREE.Vector3(0, Math.max(0.85, H * 0.075), R + R * 0.24),
      new THREE.Vector3(0, Math.max(0.45, H * 0.045), R + R * 0.28),
      new THREE.Vector3(R * 0.22, Math.max(0.45, H * 0.045), R + R * 0.28),
    ]);
    const pipeMesh = new THREE.Mesh(
      new THREE.TubeGeometry(pipeCurve, 24, Math.max(0.16, R * 0.02), 12, false),
      brushedAluminumMat
    );
    nozzleGroup.add(pipeMesh);

    const valveWheel = new THREE.Mesh(
      new THREE.TorusGeometry(Math.max(0.28, R * 0.025), Math.max(0.05, R * 0.005), 10, 24),
      valveAccentMat
    );
    valveWheel.rotation.x = Math.PI / 2;
    valveWheel.position.set(0, Math.max(1.45, H * 0.125), R + R * 0.17);
    nozzleGroup.add(valveWheel);

    shellGroup.add(nozzleGroup);
    tankGroup.add(shellGroup);

    // 5. Internal Fluid Volume Column + Meniscus Surface Rim (scales dynamically with fillPct)
    const fluidMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(R - 0.14, R - 0.14, 1, 56),
      fluidMat
    );
    fluidMesh.position.y = shellBaseY + 0.5;
    tankGroup.add(fluidMesh);

    const meniscusMat = new THREE.MeshBasicMaterial({
      color: tank.fuelType === 'Diésel' ? '#fcd34d' : tank.fuelType === 'Gasolina' ? '#6ee7b7' : '#cbd5e1',
      transparent: true,
      opacity: 0.85,
      side: THREE.DoubleSide,
    });
    const meniscusRing = new THREE.Mesh(
      new THREE.RingGeometry(Math.max(0.2, R - 0.32), R - 0.13, 56),
      meniscusMat
    );
    meniscusRing.rotation.x = -Math.PI / 2;
    tankGroup.add(meniscusRing);

    // Subtle interior structural details revealed in cutaway / exploded views
    const interiorGroup = new THREE.Group();
    if (!isFloating) {
      const centerCol = new THREE.Mesh(
        new THREE.CylinderGeometry(Math.max(0.22, R * 0.025), Math.max(0.24, R * 0.027), H - 0.25, 16),
        darkSteelMat
      );
      centerCol.position.y = shellBaseY + (H - 0.25) * 0.5;
      interiorGroup.add(centerCol);
    } else {
      const sumpRing = new THREE.Mesh(
        new THREE.TorusGeometry(R * 0.35, Math.max(0.05, R * 0.008), 8, 36),
        darkSteelMat
      );
      sumpRing.rotation.x = Math.PI / 2;
      sumpRing.position.y = shellBaseY + 0.08;
      interiorGroup.add(sumpRing);
    }
    tankGroup.add(interiorGroup);

    // 6. Roof Assembly (Conical Fixed Roof vs Internal/External Floating Roof Deck)
    const roofGroup = new THREE.Group();
    const conePeakH = Math.max(0.85, R * 0.11);

    if (!isFloating) {
      // Conical Roof (Cónico)
      const coneMesh = new THREE.Mesh(
        new THREE.ConeGeometry(R + 0.12, conePeakH, 64, 1, false),
        brushedAluminumMat
      );
      coneMesh.position.y = conePeakH * 0.5;
      coneMesh.castShadow = true;
      coneMesh.receiveShadow = true;
      roofGroup.add(coneMesh);

      // Center PV Valve / Vent Housing + Gauge Hatch
      const centerVent = new THREE.Mesh(
        new THREE.CylinderGeometry(Math.max(0.26, R * 0.028), Math.max(0.32, R * 0.032), Math.max(0.65, H * 0.05), 18),
        darkSteelMat
      );
      centerVent.position.y = conePeakH + Math.max(0.25, H * 0.022);
      roofGroup.add(centerVent);

      const ventCap = new THREE.Mesh(
        new THREE.ConeGeometry(Math.max(0.46, R * 0.045), Math.max(0.32, R * 0.03), 18),
        valveAccentMat
      );
      ventCap.position.y = conePeakH + Math.max(0.68, H * 0.055);
      roofGroup.add(ventCap);

      // Perimeter Roof Safety Handrail Ring
      const roofRailH = Math.max(0.95, H * 0.068);
      const topRail = new THREE.Mesh(
        new THREE.TorusGeometry(R - 0.15, Math.max(0.045, R * 0.004), 8, 64),
        safetyYellowMat
      );
      topRail.rotation.x = Math.PI / 2;
      topRail.position.y = roofRailH;
      roofGroup.add(topRail);

      const postRingCount = 24;
      const rPostGeo = new THREE.CylinderGeometry(0.035, 0.035, roofRailH, 6);
      const rPosts = new THREE.InstancedMesh(rPostGeo, safetyYellowMat, postRingCount);
      for (let i = 0; i < postRingCount; i += 1) {
        const a = (i / postRingCount) * Math.PI * 2;
        _dummyObj.position.set(
          Math.cos(a) * (R - 0.15),
          roofRailH * 0.5,
          Math.sin(a) * (R - 0.15)
        );
        _dummyObj.rotation.set(0, 0, 0);
        _dummyObj.scale.set(1, 1, 1);
        _dummyObj.updateMatrix();
        rPosts.setMatrixAt(i, _dummyObj.matrix);
      }
      rPosts.instanceMatrix.needsUpdate = true;
      rPosts.computeBoundingSphere();
      roofGroup.add(rPosts);
    } else {
      // Floating Roof (Flotante) — Annular Pontoon Rim + Center Deck + Primary Seal + Rolling Ladder
      const pontoonInnerR = Math.max(1.5, R * 0.78);
      const pontoonH = Math.max(0.45, H * 0.035);
      const deckShape = new THREE.Shape();
      deckShape.absarc(0, 0, R - 0.22, 0, Math.PI * 2, false);
      const holePath = new THREE.Path();
      holePath.absarc(0, 0, pontoonInnerR, 0, Math.PI * 2, true);
      deckShape.holes.push(holePath);

      const pontoonGeo = new THREE.ExtrudeGeometry(deckShape, {
        depth: pontoonH,
        bevelEnabled: true,
        bevelThickness: 0.04,
        bevelSize: 0.04,
        bevelSegments: 2,
        curveSegments: 48,
      });
      pontoonGeo.rotateX(-Math.PI / 2);
      const pontoonMesh = new THREE.Mesh(pontoonGeo, brushedAluminumMat);
      pontoonMesh.castShadow = true;
      pontoonMesh.receiveShadow = true;
      roofGroup.add(pontoonMesh);

      const centerDeck = new THREE.Mesh(
        new THREE.CylinderGeometry(pontoonInnerR + 0.08, pontoonInnerR + 0.08, Math.max(0.14, pontoonH * 0.35), 48),
        darkSteelMat
      );
      centerDeck.position.y = pontoonH * 0.28;
      centerDeck.receiveShadow = true;
      roofGroup.add(centerDeck);

      // Perimeter Primary/Secondary Wiper Seal Ring
      const sealRing = new THREE.Mesh(
        new THREE.TorusGeometry(R - 0.2, Math.max(0.09, R * 0.01), 10, 64),
        safetyYellowMat
      );
      sealRing.rotation.x = Math.PI / 2;
      sealRing.position.y = pontoonH * 0.75;
      roofGroup.add(sealRing);

      // Anti-rotation Gauge Pole & Foam Dam Ring
      const gaugePole = new THREE.Mesh(
        new THREE.CylinderGeometry(Math.max(0.14, R * 0.014), Math.max(0.14, R * 0.014), H * 0.48, 12),
        valveAccentMat
      );
      gaugePole.position.set(R * 0.45, H * 0.2, 0);
      roofGroup.add(gaugePole);
    }
    tankGroup.add(roofGroup);

    // 7. 3D CAD Engineering Dimension Lines & Floating Labels Group
    const dimGroup = new THREE.Group();
    const dimMat = new THREE.LineBasicMaterial({ color: '#38bdf8' });
    const dimRadMat = new THREE.LineBasicMaterial({ color: '#fbbf24' });
    const dimHeightMat = new THREE.LineBasicMaterial({ color: '#34d399' });

    const yDimBase = shellBaseY + H + (isFloating ? 1.4 : conePeakH + 1.4);
    const dLinePts = [
      new THREE.Vector3(-R, yDimBase, 0),
      new THREE.Vector3(R, yDimBase, 0),
      new THREE.Vector3(-R, shellBaseY + H * 0.92, 0),
      new THREE.Vector3(-R, yDimBase + 0.35, 0),
      new THREE.Vector3(R, shellBaseY + H * 0.92, 0),
      new THREE.Vector3(R, yDimBase + 0.35, 0),
    ];
    const dLines = new THREE.LineSegments(
      new THREE.BufferGeometry().setFromPoints([
        dLinePts[0], dLinePts[1],
        dLinePts[2], dLinePts[3],
        dLinePts[4], dLinePts[5],
      ]),
      dimMat
    );
    dimGroup.add(dLines);

    const diamSprite = createDimensionSprite(
      `Ø = ${tank.diameterM.toFixed(3)} m`,
      '#38bdf8',
      maxAnisotropy
    );
    diamSprite.position.set(0, yDimBase + Math.max(1.2, maxDim * 0.075), 0);
    const spriteScaleW = Math.max(3.6, maxDim * 0.3);
    diamSprite.scale.set(spriteScaleW, spriteScaleW * 0.23, 1);
    dimGroup.add(diamSprite);

    // Height dimension line on right side
    const hOffset = R + Math.max(1.8, R * 0.16);
    const hLines = new THREE.LineSegments(
      new THREE.BufferGeometry().setFromPoints([
        new THREE.Vector3(hOffset, shellBaseY, 0),
        new THREE.Vector3(hOffset, shellBaseY + H, 0),
        new THREE.Vector3(R + 0.4, shellBaseY, 0),
        new THREE.Vector3(hOffset + 0.5, shellBaseY, 0),
        new THREE.Vector3(R + 0.4, shellBaseY + H, 0),
        new THREE.Vector3(hOffset + 0.5, shellBaseY + H, 0),
      ]),
      dimHeightMat
    );
    dimGroup.add(hLines);

    const heightSprite = createDimensionSprite(
      `H = ${tank.heightM.toFixed(3)} m`,
      '#34d399',
      maxAnisotropy
    );
    heightSprite.position.set(
      hOffset + spriteScaleW * 0.56,
      shellBaseY + H * 0.5,
      0
    );
    heightSprite.scale.set(spriteScaleW, spriteScaleW * 0.23, 1);
    dimGroup.add(heightSprite);

    // Radius indicator on front-bottom pad
    const rLines = new THREE.LineSegments(
      new THREE.BufferGeometry().setFromPoints([
        new THREE.Vector3(0, 0.08, R + Math.max(1.2, R * 0.1)),
        new THREE.Vector3(R, 0.08, R + Math.max(1.2, R * 0.1)),
        new THREE.Vector3(0, 0.08, 0),
        new THREE.Vector3(0, 0.08, R + Math.max(1.3, R * 0.12)),
        new THREE.Vector3(R, 0.08, 0),
        new THREE.Vector3(R, 0.08, R + Math.max(1.3, R * 0.12)),
      ]),
      dimRadMat
    );
    dimGroup.add(rLines);

    const radiusSprite = createDimensionSprite(
      `R = ${tank.radiusM.toFixed(3)} m`,
      '#fbbf24',
      maxAnisotropy
    );
    radiusSprite.position.set(
      R * 0.5,
      Math.max(1.1, maxDim * 0.05),
      R + Math.max(2.1, R * 0.18)
    );
    radiusSprite.scale.set(spriteScaleW, spriteScaleW * 0.23, 1);
    dimGroup.add(radiusSprite);

    tankGroup.add(dimGroup);

    // Camera OrbitControls
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.06;
    controls.maxPolarAngle = Math.PI * 0.495;
    controls.minDistance = Math.max(4, maxDim * 0.45);
    controls.maxDistance = maxDim * 6;

    const getPresetVectors = (preset: CameraPresetId) => {
      const midY = shellBaseY + H * 0.48;
      if (preset === 'front') {
        return {
          pos: new THREE.Vector3(0, midY * 1.05, maxDim * 1.55),
          target: new THREE.Vector3(0, midY, 0),
        };
      }
      if (preset === 'top') {
        return {
          pos: new THREE.Vector3(0, maxDim * 1.85, 0.01),
          target: new THREE.Vector3(0, midY * 0.6, 0),
        };
      }
      if (preset === 'detail') {
        return {
          pos: new THREE.Vector3(R * 1.35, shellBaseY + H * 0.38, R * 1.38),
          target: new THREE.Vector3(R * 0.55, shellBaseY + H * 0.22, R * 0.45),
        };
      }
      return {
        pos: new THREE.Vector3(maxDim * 1.18, H * 1.28 + R * 0.42, maxDim * 1.24),
        target: new THREE.Vector3(0, midY, 0),
      };
    };

    const initPose = getPresetVectors('iso');
    camera.position.copy(initPose.pos);
    controls.target.copy(initPose.target);
    controls.update();

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    // Smooth transition & render-on-demand loop
    let frameId = 0;
    let disposed = false;
    let renderBusy = false;
    let renderDirty = false;
    let cameraTransitionActive = false;
    let currentExplode = 0;
    let currentFluidRatio = uiStateRef.current.fillPct / 100;
    let currentRotateSpeed = uiStateRef.current.autoRotate && !isSoftwareGl ? 0.72 : 0;
    let lightPhaseRad = 0.65;
    let lastTimeMs = performance.now();
    let userDragging = false;

    const syncStaticToggles = () => {
      const st = uiStateRef.current;
      const showFluid = st.cutawayMode || isFloating || st.explodedView;
      fullShellMesh.visible = !st.cutawayMode;
      cutShellMesh.visible = st.cutawayMode;
      fluidMesh.visible = showFluid;
      meniscusRing.visible = showFluid;
      interiorGroup.visible = st.cutawayMode || st.explodedView;
      dimGroup.visible = st.showDimensions;
      controls.autoRotate = !isSoftwareGl && currentRotateSpeed > 0.01 && !userDragging;
      controls.autoRotateSpeed = currentRotateSpeed;
    };
    syncStaticToggles();

    const afterDraw = (cb: () => void) => {
      if (disposed) return;
      const gl = renderer.getContext() as WebGL2RenderingContext;
      if (typeof gl.fenceSync === 'function') {
        const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
        gl.flush();
        const poll = () => {
          if (disposed) {
            if (sync) gl.deleteSync(sync);
            return;
          }
          const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
          if (state === gl.UNSIGNALED) {
            frameId = window.setTimeout(poll, 5);
          } else {
            if (sync) gl.deleteSync(sync);
            frameId = window.setTimeout(cb, 80);
          }
        };
        frameId = window.setTimeout(poll, 5);
      } else {
        frameId = window.setTimeout(cb, 80);
      }
    };

    const requestRender = () => {
      if (disposed) return;
      if (renderBusy) {
        renderDirty = true;
        return;
      }
      renderBusy = true;
      frameId = window.requestAnimationFrame(() => {
        if (disposed) return;
        renderDirty = false;
        const now = performance.now();
        const dt = Math.min(0.05, Math.max(0.001, (now - lastTimeMs) / 1000));
        lastTimeMs = now;

        syncStaticToggles();
        const st = uiStateRef.current;

        const targetExplode = st.explodedView ? 1 : 0;
        currentExplode = THREE.MathUtils.damp(currentExplode, targetExplode, 7, dt);

        const targetFluid = Math.max(0.05, Math.min(0.97, st.fillPct / 100));
        currentFluidRatio = THREE.MathUtils.damp(currentFluidRatio, targetFluid, 8, dt);

        // Apply exploded-view separation across sub-assemblies
        const sep = currentExplode * Math.max(2.2, H * 0.24);
        shellGroup.position.y = shellBaseY + sep * 0.55;
        const fluidHeight = Math.max(0.28, H * currentFluidRatio);
        fluidMesh.scale.set(1, fluidHeight, 1);
        fluidMesh.position.y = shellBaseY + sep * 0.22 + fluidHeight * 0.5;
        meniscusRing.position.y = shellBaseY + sep * 0.22 + fluidHeight + 0.015;

        const baseRoofY = isFloating
          ? shellBaseY + Math.max(0.65, H * currentFluidRatio - 0.22)
          : shellBaseY + H;
        roofGroup.position.y = baseRoofY + sep * (isFloating ? 0.9 : 1.35);

        // Smooth lighting preset interpolation (background, fog, intensities, colors)
        const presetSpec = LIGHTING_PRESETS[st.lightingMode];
        const colorLerp = 1 - Math.exp(-4.5 * dt);

        _colBg.set(presetSpec.bg);
        if (scene.background instanceof THREE.Color) {
          scene.background.lerp(_colBg, colorLerp);
        }
        _colFog.set(presetSpec.fog);
        if (scene.fog instanceof THREE.FogExp2) {
          scene.fog.color.lerp(_colFog, colorLerp);
        }
        _colHemiSky.set(presetSpec.hemiSky);
        _colHemiGround.set(presetSpec.hemiGround);
        hemiLight.color.lerp(_colHemiSky, colorLerp);
        hemiLight.groundColor.lerp(_colHemiGround, colorLerp);
        hemiLight.intensity = THREE.MathUtils.damp(hemiLight.intensity, presetSpec.hemiIntensity, 4.5, dt);

        _colKey.set(presetSpec.keyColor);
        keyLight.color.lerp(_colKey, colorLerp);
        _colRim.set(presetSpec.rimColor);
        rimLight.color.lerp(_colRim, colorLerp);
        rimLight.intensity = THREE.MathUtils.damp(rimLight.intensity, presetSpec.rimIntensity, 4.5, dt);

        _colAccent.set(presetSpec.accentColor);
        accentOrbitLight.color.lerp(_colAccent, colorLerp);
        renderer.toneMappingExposure = THREE.MathUtils.damp(
          renderer.toneMappingExposure,
          presetSpec.exposure,
          4.5,
          dt
        );

        // Dynamic sweeping specular lighting (active on hardware GPUs)
        const lightDynamicsActive = st.dynamicLighting && !isSoftwareGl;
        if (lightDynamicsActive) {
          lightPhaseRad += dt * 0.48;
          keyLight.position.set(
            Math.cos(lightPhaseRad * 0.45 + 0.8) * R * 2.55,
            H * (2.3 + Math.sin(lightPhaseRad * 0.3) * 0.35),
            Math.sin(lightPhaseRad * 0.45 + 0.8) * R * 2.25
          );
          keyLight.intensity = THREE.MathUtils.damp(
            keyLight.intensity,
            presetSpec.keyIntensity * (1 + Math.sin(lightPhaseRad * 0.7) * 0.08),
            5,
            dt
          );
          accentOrbitLight.position.set(
            Math.cos(lightPhaseRad) * (R + Math.max(4.5, R * 0.65)),
            H * (0.68 + Math.sin(lightPhaseRad * 1.4) * 0.24),
            Math.sin(lightPhaseRad) * (R + Math.max(4.5, R * 0.65))
          );
          accentOrbitLight.intensity = THREE.MathUtils.damp(
            accentOrbitLight.intensity,
            presetSpec.accentIntensity * (0.85 + Math.sin(lightPhaseRad * 1.7) * 0.25) * Math.max(1, maxDim * 0.14),
            5,
            dt
          );
          warmBounceLight.position.set(
            Math.cos(lightPhaseRad + Math.PI) * (R + Math.max(3.8, R * 0.55)),
            H * (0.38 + Math.cos(lightPhaseRad * 1.1) * 0.16),
            Math.sin(lightPhaseRad + Math.PI) * (R + Math.max(3.8, R * 0.55))
          );
          warmBounceLight.intensity = THREE.MathUtils.damp(
            warmBounceLight.intensity,
            (st.lightingMode === 'nocturno' ? 2.4 : 1.0) * Math.max(1, maxDim * 0.1),
            4.5,
            dt
          );
        } else {
          keyLight.intensity = THREE.MathUtils.damp(keyLight.intensity, presetSpec.keyIntensity, 4.5, dt);
          accentOrbitLight.intensity = THREE.MathUtils.damp(
            accentOrbitLight.intensity,
            presetSpec.accentIntensity * Math.max(1, maxDim * 0.1),
            4.5,
            dt
          );
          warmBounceLight.intensity = THREE.MathUtils.damp(warmBounceLight.intensity, 0.75 * Math.max(1, maxDim * 0.08), 4.5, dt);
        }

        // Smoothly damped auto-rotation ramp (glides smoothly on start/stop/drag)
        const targetRotateSpeed = st.autoRotate && !isSoftwareGl && !userDragging ? 0.72 : 0;
        currentRotateSpeed = THREE.MathUtils.damp(currentRotateSpeed, targetRotateSpeed, 3.2, dt);
        controls.autoRotate = !isSoftwareGl && currentRotateSpeed > 0.01 && !userDragging;
        controls.autoRotateSpeed = currentRotateSpeed;

        const lightingStillSettling =
          Math.abs(hemiLight.intensity - presetSpec.hemiIntensity) > 0.01 ||
          Math.abs(renderer.toneMappingExposure - presetSpec.exposure) > 0.005 ||
          Math.abs(currentRotateSpeed - targetRotateSpeed) > 0.01;

        // Camera preset damping (cancels on user interaction)
        let keepAnimating =
          Math.abs(currentExplode - targetExplode) > 0.003 ||
          Math.abs(currentFluidRatio - targetFluid) > 0.003 ||
          lightingStillSettling ||
          lightDynamicsActive ||
          (st.autoRotate && !isSoftwareGl);

        if (cameraTransitionActive) {
          camera.position.x = THREE.MathUtils.damp(camera.position.x, _camGoalPos.x, 7, dt);
          camera.position.y = THREE.MathUtils.damp(camera.position.y, _camGoalPos.y, 7, dt);
          camera.position.z = THREE.MathUtils.damp(camera.position.z, _camGoalPos.z, 7, dt);
          controls.target.x = THREE.MathUtils.damp(controls.target.x, _camGoalTarget.x, 7, dt);
          controls.target.y = THREE.MathUtils.damp(controls.target.y, _camGoalTarget.y, 7, dt);
          controls.target.z = THREE.MathUtils.damp(controls.target.z, _camGoalTarget.z, 7, dt);

          _targetVec.copy(camera.position).sub(_camGoalPos);
          if (_targetVec.lengthSq() < 0.02) {
            cameraTransitionActive = false;
          } else {
            keepAnimating = true;
          }
        }

        controls.update();
        renderer.render(scene, camera);

        const done = () => {
          renderBusy = false;
          if (!disposed && (renderDirty || keepAnimating)) {
            requestRender();
          }
        };
        if (isSoftwareGl) afterDraw(done);
        else done();
      });
    };

    const handleControlsStart = () => {
      cameraTransitionActive = false;
      userDragging = true;
    };
    const handleControlsEnd = () => {
      userDragging = false;
      requestRender();
    };
    const handleControlsChange = () => {
      requestRender();
    };
    controls.addEventListener('start', handleControlsStart);
    controls.addEventListener('end', handleControlsEnd);
    controls.addEventListener('change', handleControlsChange);

    sceneControllerRef.current = {
      applyPreset: (preset: CameraPresetId) => {
        const pose = getPresetVectors(preset);
        _camGoalPos.copy(pose.pos);
        _camGoalTarget.copy(pose.target);
        cameraTransitionActive = true;
        requestRender();
      },
      requestRender,
      syncVisibility: () => {
        syncStaticToggles();
        requestRender();
      },
    };

    const handleResize = () => {
      if (!container || disposed) return;
      const w = Math.max(container.clientWidth, 280);
      const h = Math.max(container.clientHeight, 260);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      requestRender();
    };

    const resizeObserver =
      typeof ResizeObserver !== 'undefined' ? new ResizeObserver(handleResize) : null;
    resizeObserver?.observe(container);
    window.addEventListener('resize', handleResize);

    // Initial render
    requestRender();

    return () => {
      disposed = true;
      sceneControllerRef.current = null;
      window.cancelAnimationFrame(frameId);
      window.clearTimeout(frameId);
      window.removeEventListener('resize', handleResize);
      resizeObserver?.disconnect();
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', onContextRestored);
      controls.removeEventListener('start', handleControlsStart);
      controls.removeEventListener('end', handleControlsEnd);
      controls.removeEventListener('change', handleControlsChange);
      controls.dispose();
      envTarget.dispose();
      disposeObject3DTree(scene);
      renderer.dispose();
      if (container.contains(renderer.domElement)) {
        container.removeChild(renderer.domElement);
      }
    };
  }, [tank]);

  return (
    <div
      ref={rootRef}
      className={
        isFullscreen
          ? 'fixed inset-0 z-[80] h-[100dvh] w-screen overflow-hidden bg-[#0b1322] select-none'
          : `relative w-full overflow-hidden rounded-xl border border-slate-800 bg-[#0b1322] select-none ${
              className || 'h-[430px] sm:h-[520px]'
            }`
      }
    >
      {/* Isolated WebGL Canvas Container */}
      <div ref={mountRef} className="h-full w-full cursor-grab active:cursor-grabbing" />

      {/* Minimal Top-Left Spec Badge (Zero Center Occlusion) */}
      <div className="pointer-events-none absolute left-3 top-3 max-w-[calc(100%-172px)] rounded-lg border border-slate-700/80 bg-slate-950/90 px-3 py-2 text-xs text-slate-100 shadow-lg">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-mono font-extrabold text-sky-300">{tank.displayCode}</span>
          <span className="text-slate-500">·</span>
          <span className="font-semibold text-white">Techo {tank.roofType}</span>
          <span className="text-slate-500">·</span>
          <span className="font-semibold text-amber-300">{tank.fuelType}</span>
        </div>
        <div className="mt-0.5 font-mono text-[11px] text-slate-300 tabular-nums">
          Ø {tank.diameterM}m · R {tank.radiusM}m · H {tank.heightM}m ·{' '}
          {tank.volumeBarrels.toLocaleString('es-VE', { maximumFractionDigits: 2 })} Bbl
        </div>
      </div>

      {/* Top-Right Fullscreen Toggle */}
      <button
        type="button"
        onClick={toggleFullscreen}
        aria-label={isFullscreen ? 'Salir de pantalla completa 3D' : 'Ver modelo 3D en pantalla completa'}
        className="absolute right-3 top-3 z-10 inline-flex min-h-[36px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-700/90 bg-slate-950/90 px-3 py-1.5 text-xs font-semibold text-slate-100 shadow-lg transition-colors hover:border-sky-500 hover:bg-sky-700"
      >
        {isFullscreen ? (
          <>
            <Minimize2 className="h-3.5 w-3.5" />
            <span>Salir</span>
          </>
        ) : (
          <>
            <Maximize2 className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Pantalla completa</span>
          </>
        )}
      </button>

      {/* Graceful WebGL Context Loss Fallback */}
      {webglLost && (
        <div className="absolute inset-0 z-20 flex items-center justify-center bg-slate-950/95 p-6 text-center text-slate-200">
          <div className="max-w-xs space-y-1.5 rounded-xl border border-slate-800 bg-slate-900 p-4">
            <div className="text-sm font-bold text-white">Vista 3D en recuperación</div>
            <p className="text-xs text-slate-400">
              El contexto gráfico se interrumpió temporalmente. Cambie a Plano 2D o seleccione otro tanque.
            </p>
          </div>
        </div>
      )}

      {/* Collapsible Unified Bottom Control Dock (Zero Center Occlusion, No backdrop-blur) */}
      <div className="pointer-events-none absolute inset-x-0 bottom-2.5 z-10 flex flex-col items-center px-2.5">
        <button
          type="button"
          onClick={() => setHudExpanded((v) => !v)}
          className="pointer-events-auto mb-1 inline-flex items-center gap-1 rounded-md border border-slate-700/80 bg-slate-950/90 px-2.5 py-0.5 text-[10px] font-semibold text-slate-300 transition-colors hover:border-sky-500 hover:text-white"
        >
          {hudExpanded ? (
            <>
              <ChevronDown className="h-3 w-3" />
              <span>Ocultar controles</span>
            </>
          ) : (
            <>
              <ChevronUp className="h-3 w-3" />
              <span>Mostrar controles 3D</span>
            </>
          )}
        </button>

        {hudExpanded && (
          <div className="pointer-events-auto flex max-w-full flex-wrap items-center justify-center gap-1.5 rounded-xl border border-slate-700/90 bg-slate-950/92 px-2.5 py-2 text-[11px] text-slate-100 shadow-xl">
            {/* Camera Presets */}
            <div className="flex items-center gap-1 border-r border-slate-800 pr-2">
              {(
                [
                  { id: 'iso', label: 'Iso' },
                  { id: 'front', label: 'Frontal' },
                  { id: 'top', label: 'Planta' },
                  { id: 'detail', label: 'Detalle' },
                ] as const
              ).map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => {
                    setActivePreset(preset.id);
                    sceneControllerRef.current?.applyPreset(preset.id);
                  }}
                  className={`whitespace-nowrap rounded-md px-2 py-1 text-[11px] font-semibold transition-colors ${
                    activePreset === preset.id
                      ? 'bg-sky-600 text-white'
                      : 'bg-slate-800/90 text-slate-300 hover:bg-slate-700 hover:text-white'
                  }`}
                >
                  {preset.label}
                </button>
              ))}
            </div>

            {/* Interactive Engineering Toggles */}
            <div className="flex items-center gap-1 border-r border-slate-800 pr-2">
              <button
                type="button"
                onClick={() => setCutawayMode((v) => !v)}
                aria-pressed={cutawayMode}
                title="Mostrar sección interior y nivel de líquido"
                className={`inline-flex items-center gap-1 whitespace-nowrap rounded-md px-2 py-1 text-[11px] font-semibold transition-colors ${
                  cutawayMode
                    ? 'bg-amber-600 text-white'
                    : 'bg-slate-800/90 text-slate-300 hover:bg-slate-700 hover:text-white'
                }`}
              >
                <Scissors className="h-3 w-3" />
                <span>Corte</span>
              </button>

              <button
                type="button"
                onClick={() => setExplodedView((v) => !v)}
                aria-pressed={explodedView}
                title="Separar subconjuntos (Base, Cuerpo, Líquido, Techo)"
                className={`inline-flex items-center gap-1 whitespace-nowrap rounded-md px-2 py-1 text-[11px] font-semibold transition-colors ${
                  explodedView
                    ? 'bg-amber-600 text-white'
                    : 'bg-slate-800/90 text-slate-300 hover:bg-slate-700 hover:text-white'
                }`}
              >
                <Layers className="h-3 w-3" />
                <span>Explosión</span>
              </button>

              <button
                type="button"
                onClick={() => setShowDimensions((v) => !v)}
                aria-pressed={showDimensions}
                title="Mostrar u ocultar cotas 3D"
                className={`inline-flex items-center gap-1 whitespace-nowrap rounded-md px-2 py-1 text-[11px] font-semibold transition-colors ${
                  showDimensions
                    ? 'bg-emerald-700 text-white'
                    : 'bg-slate-800/90 text-slate-300 hover:bg-slate-700 hover:text-white'
                }`}
              >
                <Ruler className="h-3 w-3" />
                <span>Cotas</span>
              </button>

              <button
                type="button"
                onClick={() =>
                  setLightingMode((curr) => {
                    const idx = LIGHTING_ORDER.indexOf(curr);
                    return LIGHTING_ORDER[(idx + 1) % LIGHTING_ORDER.length];
                  })
                }
                title="Cambiar ambiente de iluminación 3D (Estudio / Solar / Inspección / Nocturno)"
                className="inline-flex items-center gap-1 whitespace-nowrap rounded-md bg-slate-800/90 px-2 py-1 text-[11px] font-semibold text-amber-200 transition-colors hover:bg-slate-700 hover:text-white"
              >
                <Sun className="h-3 w-3" />
                <span>{LIGHTING_PRESETS[lightingMode].label}</span>
              </button>

              {!isSoftGl && (
                <button
                  type="button"
                  onClick={() => setDynamicLighting((v) => !v)}
                  aria-pressed={dynamicLighting}
                  title="Activar barrido de iluminación dinámica sobre costuras y techo"
                  className={`inline-flex items-center gap-1 whitespace-nowrap rounded-md px-2 py-1 text-[11px] font-semibold transition-colors ${
                    dynamicLighting
                      ? 'bg-indigo-600 text-white'
                      : 'bg-slate-800/90 text-slate-300 hover:bg-slate-700 hover:text-white'
                  }`}
                >
                  <Sparkles className="h-3 w-3" />
                  <span>Luz Din.</span>
                </button>
              )}

              {!isSoftGl && (
                <button
                  type="button"
                  onClick={() => setAutoRotate((v) => !v)}
                  aria-pressed={autoRotate}
                  title="Rotación suave continua de la cámara"
                  className={`inline-flex items-center gap-1 whitespace-nowrap rounded-md px-2 py-1 text-[11px] font-semibold transition-colors ${
                    autoRotate
                      ? 'bg-sky-700 text-white'
                      : 'bg-slate-800/90 text-slate-300 hover:bg-slate-700 hover:text-white'
                  }`}
                >
                  <RotateCw className="h-3 w-3" />
                  <span>Girar</span>
                </button>
              )}
            </div>

            {/* Synchronized Fill Level Slider */}
            <label className="flex items-center gap-2 whitespace-nowrap px-1 font-mono text-[11px] text-slate-200 tabular-nums">
              <span className="text-slate-400">Nivel</span>
              <input
                type="range"
                min={5}
                max={100}
                value={fillPct}
                onChange={(e) => setFillPct(Number(e.target.value))}
                aria-label="Nivel de llenado del tanque en 3D"
                className="h-1.5 w-16 cursor-pointer accent-sky-500 sm:w-20"
              />
              <span className="min-w-[3.1rem] text-right font-bold text-sky-300">{fillPct}%</span>
            </label>
          </div>
        )}
      </div>
    </div>
  );
}
