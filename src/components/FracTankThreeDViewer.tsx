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
import { FracTankTechMetadata } from '../data/fracTankData';
import { useFullscreenState } from '../hooks/useFullscreenState';
import {
  OFFICIAL_LOGO_ASPECT_RATIO,
  OFFICIAL_LOGO_DATA_URL,
} from '../utils/officialLogoBase64';

interface FracTankThreeDViewerProps {
  fracTank: FracTankTechMetadata;
  fillPct?: number;
  onChangeFillPct?: (pct: number) => void;
  className?: string;
}

type FracCameraPresetId = 'iso' | 'side' | 'endA' | 'endB' | 'top';
type FracLightingModeId = 'estudio' | 'solar' | 'inspeccion' | 'nocturno';

interface FracLightingPreset {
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

const FRAC_LIGHTING_PRESETS: Record<FracLightingModeId, FracLightingPreset> = {
  estudio: {
    label: 'Estudio',
    bg: '#0b1322',
    fog: '#0b1322',
    hemiSky: '#f8fafc',
    hemiGround: '#1e293b',
    hemiIntensity: 0.72,
    keyColor: '#fff7ed',
    keyIntensity: 2.05,
    rimColor: '#93c5fd',
    rimIntensity: 0.85,
    accentColor: '#fbbf24',
    accentIntensity: 1.5,
    exposure: 1.08,
  },
  solar: {
    label: 'Solar',
    bg: '#162844',
    fog: '#1e3a5f',
    hemiSky: '#e0f2fe',
    hemiGround: '#475569',
    hemiIntensity: 1.02,
    keyColor: '#ffedd5',
    keyIntensity: 2.65,
    rimColor: '#7dd3fc',
    rimIntensity: 0.65,
    accentColor: '#fbbf24',
    accentIntensity: 1.85,
    exposure: 1.18,
  },
  inspeccion: {
    label: 'Inspección',
    bg: '#0f172a',
    fog: '#0f172a',
    hemiSky: '#f8fafc',
    hemiGround: '#334155',
    hemiIntensity: 0.96,
    keyColor: '#f8fafc',
    keyIntensity: 2.25,
    rimColor: '#a5f3fc',
    rimIntensity: 1.25,
    accentColor: '#22d3ee',
    accentIntensity: 2.2,
    exposure: 1.15,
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
    accentColor: '#f59e0b',
    accentIntensity: 2.8,
    exposure: 1.05,
  },
};

const FRAC_LIGHTING_ORDER: FracLightingModeId[] = ['estudio', 'solar', 'inspeccion', 'nocturno'];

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

let cachedWhiteLogoCanvas: HTMLCanvasElement | null = null;
let whiteLogoPromise: Promise<HTMLCanvasElement | null> | null = null;

function getWhiteOfficialLogoCanvas(): Promise<HTMLCanvasElement | null> {
  if (cachedWhiteLogoCanvas) {
    return Promise.resolve(cachedWhiteLogoCanvas);
  }
  if (whiteLogoPromise) {
    return whiteLogoPromise;
  }
  if (typeof window === 'undefined' || typeof Image === 'undefined') {
    return Promise.resolve(null);
  }

  whiteLogoPromise = new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      try {
        const w = img.naturalWidth || 677;
        const h = img.naturalHeight || 462;
        const off = document.createElement('canvas');
        off.width = w;
        off.height = h;
        const octx = off.getContext('2d');
        if (!octx) {
          resolve(null);
          return;
        }
        octx.drawImage(img, 0, 0, w, h);
        const imgData = octx.getImageData(0, 0, w, h);
        const data = imgData.data;

        for (let i = 0; i < data.length; i += 4) {
          const r = data[i];
          const g = data[i + 1];
          const b = data[i + 2];
          const srcA = data[i + 3] / 255;

          // Measure ink density across both black linework and crimson corporate lettering
          const minChannel = Math.min(r, g, b);
          const luma = 0.299 * r + 0.587 * g + 0.114 * b;
          const inkStrength = Math.max(255 - minChannel, (255 - luma) * 1.15);

          if (inkStrength <= 22 || srcA === 0) {
            data[i + 3] = 0;
          } else {
            data[i] = 255;
            data[i + 1] = 255;
            data[i + 2] = 255;
            data[i + 3] = Math.min(
              255,
              Math.round((inkStrength - 22) * 1.65 * srcA)
            );
          }
        }

        octx.putImageData(imgData, 0, 0);
        cachedWhiteLogoCanvas = off;
        resolve(off);
      } catch {
        resolve(null);
      }
    };
    img.onerror = () => resolve(null);
    img.src = OFFICIAL_LOGO_DATA_URL;
  });

  return whiteLogoPromise;
}

if (typeof window !== 'undefined') {
  void getWhiteOfficialLogoCanvas();
}

function drawCorporateStencilFallback(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  targetWidth: number
) {
  const scale = targetWidth / 220;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(scale, scale);

  const stencilColor = 'rgba(255, 255, 255, 0.96)';
  ctx.shadowColor = 'rgba(20, 8, 6, 0.48)';
  ctx.shadowBlur = 4;
  ctx.shadowOffsetX = 0;
  ctx.shadowOffsetY = 1.5;

  ctx.strokeStyle = stencilColor;
  ctx.fillStyle = stencilColor;
  ctx.lineWidth = 2.4;

  // Warehouse gable + tall spire tower silhouette matching official logo
  ctx.beginPath();
  ctx.moveTo(-48, 22);
  ctx.lineTo(-48, -22);
  ctx.lineTo(-14, -42);
  ctx.lineTo(2, -33);
  ctx.moveTo(-54, -19);
  ctx.lineTo(-14, -42);
  ctx.stroke();

  // Tall right tower + floor lines
  ctx.strokeRect(2, -62, 44, 84);
  ctx.beginPath();
  ctx.moveTo(10, -76);
  ctx.lineTo(10, -24);
  ctx.moveTo(-36, -46);
  ctx.lineTo(-36, 4);
  ctx.stroke();
  for (let fy = -52; fy <= -10; fy += 10) {
    ctx.beginPath();
    ctx.moveTo(10, fy);
    ctx.lineTo(38, fy);
    ctx.stroke();
  }

  // Twin ground bars
  ctx.fillRect(-66, 26, 130, 2.4);
  ctx.fillRect(-52, 32, 102, 2.2);

  // Corporate text
  ctx.font = 'bold 15px "Arial Narrow", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('INVERSORA LA EXPERTA B.G, C.A', 0, 50);

  ctx.font = 'bold 12px "Arial Narrow", system-ui, sans-serif';
  ctx.fillText('RIF J-410856882', 0, 66);

  ctx.restore();
}

function stampOfficialLogoStencil(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  targetWidth: number
) {
  if (!cachedWhiteLogoCanvas) {
    drawCorporateStencilFallback(ctx, cx, cy, targetWidth);
    return;
  }
  const targetHeight = targetWidth / OFFICIAL_LOGO_ASPECT_RATIO;
  ctx.save();
  ctx.shadowColor = 'rgba(20, 8, 6, 0.5)';
  ctx.shadowBlur = 5;
  ctx.shadowOffsetX = 0;
  ctx.shadowOffsetY = 1.5;
  ctx.drawImage(
    cachedWhiteLogoCanvas,
    cx - targetWidth / 2,
    cy - targetHeight / 2,
    targetWidth,
    targetHeight
  );
  ctx.restore();
}

function paintLongSideOxideWall(
  ctx: CanvasRenderingContext2D,
  baysCount: number
) {
  // Matte/satin reddish-brown industrial oxide primer
  const grad = ctx.createLinearGradient(0, 0, 0, 512);
  grad.addColorStop(0, '#9e5446');
  grad.addColorStop(0.5, '#8c493d');
  grad.addColorStop(1, '#753b31');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 2048, 512);

  // Welded steel plate bays (dynamic baysCount) with subtle weathering
  const bayW = 2048 / baysCount;
  for (let i = 0; i < baysCount; i += 1) {
    const shade = ((i * 11) % 5) * 4;
    ctx.fillStyle = `rgba(255, 210, 195, ${0.02 + shade * 0.003})`;
    ctx.fillRect(i * bayW + 3, 4, bayW - 6, 504);

    if (i > 0) {
      // Subtle vertical weld seam
      ctx.fillStyle = 'rgba(54, 24, 19, 0.55)';
      ctx.fillRect(i * bayW - 2, 0, 4, 512);
      ctx.fillStyle = 'rgba(218, 145, 130, 0.22)';
      ctx.fillRect(i * bayW + 2, 0, 2, 512);
    }
  }

  // Subtle primer micro-texture & lower soil/dust splash near skid
  for (let n = 0; n < 3200; n += 1) {
    const x = (n * 193) % 2048;
    const y = (n * 97) % 512;
    const dark = n % 2 === 0;
    ctx.fillStyle = dark ? 'rgba(42, 18, 14, 0.07)' : 'rgba(220, 150, 135, 0.05)';
    ctx.fillRect(x, y, 3, 2);
  }

  const dustGrad = ctx.createLinearGradient(0, 445, 0, 512);
  dustGrad.addColorStop(0, 'rgba(62, 42, 34, 0)');
  dustGrad.addColorStop(1, 'rgba(52, 36, 28, 0.36)');
  ctx.fillStyle = dustGrad;
  ctx.fillRect(0, 445, 2048, 67);

  // Top and bottom flange shadow stripes
  ctx.fillStyle = 'rgba(45, 20, 16, 0.42)';
  ctx.fillRect(0, 0, 2048, 8);
  ctx.fillRect(0, 502, 2048, 10);

  // Centered official white corporate stencil
  stampOfficialLogoStencil(ctx, 1024, 206, 242);
}

function createLongSideOxideTexture(
  baysCount: number,
  maxAnisotropy: number,
  onReady?: () => void
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 2048;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    paintLongSideOxideWall(ctx, baysCount);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.anisotropy = Math.max(1, Math.min(8, maxAnisotropy));
  tex.needsUpdate = true;

  if (!cachedWhiteLogoCanvas && ctx) {
    void getWhiteOfficialLogoCanvas().then((logoCanvas) => {
      if (!logoCanvas) return;
      paintLongSideOxideWall(ctx, baysCount);
      tex.needsUpdate = true;
      onReady?.();
    });
  }

  return tex;
}

function paintEndWallOxide(
  ctx: CanvasRenderingContext2D,
  stencilPosition: 'top-left' | 'top-right'
) {
  const grad = ctx.createLinearGradient(0, 0, 0, 512);
  grad.addColorStop(0, '#9d5345');
  grad.addColorStop(0.5, '#8b483c');
  grad.addColorStop(1, '#73392f');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 512);

  // Center plate weld seam
  ctx.fillStyle = 'rgba(54, 24, 19, 0.45)';
  ctx.fillRect(254, 0, 4, 512);

  for (let n = 0; n < 1200; n += 1) {
    const x = (n * 131) % 512;
    const y = (n * 73) % 512;
    ctx.fillStyle = n % 2 === 0 ? 'rgba(42, 18, 14, 0.06)' : 'rgba(220, 150, 135, 0.05)';
    ctx.fillRect(x, y, 2, 2);
  }

  const dustGrad = ctx.createLinearGradient(0, 445, 0, 512);
  dustGrad.addColorStop(0, 'rgba(62, 42, 34, 0)');
  dustGrad.addColorStop(1, 'rgba(52, 36, 28, 0.34)');
  ctx.fillStyle = dustGrad;
  ctx.fillRect(0, 445, 512, 67);

  // Corporate corner stencil verified in Photos 2 & 3
  const sx = stencilPosition === 'top-left' ? 128 : 384;
  stampOfficialLogoStencil(ctx, sx, 134, 158);
}

function createEndWallOxideTexture(
  stencilPosition: 'top-left' | 'top-right',
  maxAnisotropy: number,
  onReady?: () => void
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    paintEndWallOxide(ctx, stencilPosition);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.anisotropy = Math.max(1, Math.min(8, maxAnisotropy));
  tex.needsUpdate = true;

  if (!cachedWhiteLogoCanvas && ctx) {
    void getWhiteOfficialLogoCanvas().then((logoCanvas) => {
      if (!logoCanvas) return;
      paintEndWallOxide(ctx, stencilPosition);
      tex.needsUpdate = true;
      onReady?.();
    });
  }

  return tex;
}

function createRoofOxideTexture(
  baysCount: number,
  maxAnisotropy: number
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 2048;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    // Slightly sun-bleached top roof primer seen in Photo 1
    ctx.fillStyle = '#aa5e4f';
    ctx.fillRect(0, 0, 2048, 512);

    const bayW = 2048 / baysCount;
    for (let i = 0; i < baysCount; i += 1) {
      const shade = ((i * 7) % 4) * 5;
      ctx.fillStyle = `rgba(255, 225, 210, ${0.03 + shade * 0.004})`;
      ctx.fillRect(i * bayW + 2, 2, bayW - 4, 508);

      if (i > 0) {
        ctx.fillStyle = 'rgba(64, 28, 22, 0.58)';
        ctx.fillRect(i * bayW - 2, 0, 4, 512);
      }
    }

    // Longitudinal centerline weld seam
    ctx.fillStyle = 'rgba(64, 28, 22, 0.55)';
    ctx.fillRect(0, 254, 2048, 4);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.anisotropy = Math.max(1, Math.min(8, maxAnisotropy));
  tex.needsUpdate = true;
  return tex;
}

function createYardGroundTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#475569';
    ctx.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 4200; i += 1) {
      const x = (i * 109) % 512;
      const y = (i * 179) % 512;
      const v = 76 + ((i * 29) % 34);
      ctx.fillStyle = `rgb(${v},${v + 2},${v + 6})`;
      ctx.fillRect(x, y, 2, 2);
    }
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.14)';
    ctx.lineWidth = 1;
    for (let g = 0; g <= 512; g += 64) {
      ctx.beginPath();
      ctx.moveTo(g, 0);
      ctx.lineTo(g, 512);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, g);
      ctx.lineTo(512, g);
      ctx.stroke();
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(4, 3);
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
  canvas.width = 440;
  canvas.height = 96;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = 'rgba(15, 23, 42, 0.94)';
    ctx.beginPath();
    ctx.roundRect(6, 6, 428, 84, 14);
    ctx.fill();
    ctx.strokeStyle = accentColor;
    ctx.lineWidth = 4;
    ctx.stroke();

    ctx.fillStyle = '#f8fafc';
    ctx.font = 'bold 30px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, 220, 49);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.max(1, Math.min(4, maxAnisotropy));
  tex.needsUpdate = true;

  const mat = new THREE.SpriteMaterial({
    map: tex,
    depthTest: false,
    depthWrite: false,
  });
  const sprite = new THREE.Sprite(mat);
  sprite.renderOrder = 10;
  return sprite;
}

function disposeObject3DTree(root: THREE.Object3D) {
  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (mesh.geometry) {
      mesh.geometry.dispose();
    }
    const matOrArr = (obj as { material?: THREE.Material | THREE.Material[] }).material;
    if (matOrArr) {
      const mats = Array.isArray(matOrArr) ? matOrArr : [matOrArr];
      mats.forEach((m) => {
        Object.values(m).forEach((val) => {
          if (val && typeof val === 'object' && 'isTexture' in val) {
            (val as THREE.Texture).dispose();
          }
        });
        m.dispose();
      });
    }
  });
}

export function FracTankThreeDViewer({
  fracTank,
  fillPct: externalFillPct,
  onChangeFillPct,
  className = '',
}: FracTankThreeDViewerProps) {
  const rootRef = useRef<HTMLDivElement | null>(null);
  const mountRef = useRef<HTMLDivElement | null>(null);
  const { isFullscreen, toggleFullscreen } = useFullscreenState(rootRef);

  const [internalFillPct, setInternalFillPct] = useState<number>(68);
  const [cutawayMode, setCutawayMode] = useState<boolean>(false);
  const [explodedView, setExplodedView] = useState<boolean>(false);
  const [showDimensions, setShowDimensions] = useState<boolean>(true);
  const [autoRotate, setAutoRotate] = useState<boolean>(true);
  const [dynamicLighting, setDynamicLighting] = useState<boolean>(true);
  const [lightingMode, setLightingMode] = useState<FracLightingModeId>('estudio');
  const [activePreset, setActivePreset] = useState<FracCameraPresetId>('iso');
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
    lightingMode: 'estudio' as FracLightingModeId,
    fillPct: 68,
  });

  const sceneControllerRef = useRef<{
    applyPreset: (preset: FracCameraPresetId) => void;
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

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = probeSoftwareWebGL();
    setIsSoftGl(isSoftwareGl);
    setWebglLost(false);
    const width = Math.max(container.clientWidth, 320);
    const height = Math.max(container.clientHeight, 300);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#0b1322');
    scene.fog = new THREE.FogExp2('#0b1322', 0.004);

    const L = fracTank.lengthM; // 11.50 m (X-axis)
    const W = fracTank.widthM; // 2.40 m (Z-axis)
    const H = fracTank.heightM; // 2.40 m (Y-axis total)
    const skidH = 0.14;
    const bodyH = H - skidH; // 2.26 m
    const bodyCenterY = skidH + bodyH * 0.5;
    const maxDim = Math.max(L, W, H);

    const camera = new THREE.PerspectiveCamera(40, width / height, 0.15, 160);

    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      powerPreference: 'high-performance',
    });
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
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

    // Environment & Lighting Rig
    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTarget = pmrem.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = envTarget.texture;
    pmrem.dispose();

    const hemiLight = new THREE.HemisphereLight('#f8fafc', '#1e293b', 0.72);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight('#fff7ed', 2.05);
    keyLight.position.set(11, 14, 10);
    keyLight.castShadow = !isSoftwareGl;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.camera.near = 2;
    keyLight.shadow.camera.far = 42;
    keyLight.shadow.camera.left = -8;
    keyLight.shadow.camera.right = 8;
    keyLight.shadow.camera.top = 8;
    keyLight.shadow.camera.bottom = -8;
    keyLight.shadow.bias = -0.0005;
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight('#93c5fd', 0.85);
    rimLight.position.set(-10, 7, -9);
    scene.add(rimLight);

    const accentOrbitLight = new THREE.PointLight('#fbbf24', 1.5, 42, 1.4);
    accentOrbitLight.position.set(L * 0.72, H * 1.45, W * 2.2);
    scene.add(accentOrbitLight);

    const coolBounceLight = new THREE.PointLight('#38bdf8', 0.85, 36, 1.5);
    coolBounceLight.position.set(-L * 0.65, H * 0.9, -W * 2.0);
    scene.add(coolBounceLight);

    let textureReadyRerender: (() => void) | null = null;
    const onLogoTextureReady = () => {
      textureReadyRerender?.();
    };

    // Textures & Calibrated Industrial Materials
    const longSideTex = createLongSideOxideTexture(
      fracTank.baysCount,
      maxAnisotropy,
      onLogoTextureReady
    );
    const endATex = createEndWallOxideTexture(
      'top-left',
      maxAnisotropy,
      onLogoTextureReady
    );
    const endBTex = createEndWallOxideTexture(
      'top-right',
      maxAnisotropy,
      onLogoTextureReady
    );
    const roofTex = createRoofOxideTexture(fracTank.baysCount, maxAnisotropy);
    const yardTex = createYardGroundTexture(maxAnisotropy);

    const oxideLongWallMat = new THREE.MeshStandardMaterial({
      map: longSideTex,
      roughness: 0.72,
      metalness: 0.22,
    });
    const oxideEndAMat = new THREE.MeshStandardMaterial({
      map: endATex,
      roughness: 0.72,
      metalness: 0.22,
    });
    const oxideEndBMat = new THREE.MeshStandardMaterial({
      map: endBTex,
      roughness: 0.72,
      metalness: 0.22,
    });
    const oxidePlainMat = new THREE.MeshStandardMaterial({
      color: '#88463a',
      roughness: 0.74,
      metalness: 0.24,
      side: THREE.DoubleSide,
    });
    const oxideRoofMat = new THREE.MeshStandardMaterial({
      map: roofTex,
      roughness: 0.68,
      metalness: 0.22,
    });
    const oxideSkidMat = new THREE.MeshStandardMaterial({
      color: '#6e362c',
      roughness: 0.76,
      metalness: 0.34,
    });
    const galvPipeMat = new THREE.MeshStandardMaterial({
      color: '#cbd5e1',
      roughness: 0.34,
      metalness: 0.76,
    });
    const darkSteelMat = new THREE.MeshStandardMaterial({
      color: '#273244',
      roughness: 0.42,
      metalness: 0.78,
    });
    const safetyYellowMat = new THREE.MeshStandardMaterial({
      color: '#eab308',
      roughness: 0.38,
      metalness: 0.22,
    });
    const valveRedMat = new THREE.MeshStandardMaterial({
      color: '#dc2626',
      roughness: 0.42,
      metalness: 0.3,
    });
    const yardPadMat = new THREE.MeshStandardMaterial({
      map: yardTex,
      roughness: 0.92,
      metalness: 0.05,
    });
    const fluidMat = new THREE.MeshPhysicalMaterial({
      color: '#b45309',
      roughness: 0.16,
      metalness: 0.04,
      transparent: true,
      opacity: isSoftwareGl ? 0.72 : 0.76,
      transmission: isSoftwareGl ? 0 : 0.16,
    });

    // Root Model Group
    const fracGroup = new THREE.Group();
    scene.add(fracGroup);

    // 1. Ground Yard Pad
    const padMesh = new THREE.Mesh(
      new THREE.BoxGeometry(L + 5.6, 0.22, W + 5.2),
      yardPadMat
    );
    padMesh.position.y = -0.11;
    padMesh.receiveShadow = true;
    fracGroup.add(padMesh);

    const padTrim = new THREE.Mesh(
      new THREE.BoxGeometry(L + 5.72, 0.1, W + 5.32),
      darkSteelMat
    );
    padTrim.position.y = -0.15;
    fracGroup.add(padTrim);

    // 2. Skid Foundation, Longitudinal Runners & End A / End B Tow Bumper Bars
    const skidGroup = new THREE.Group();
    [-W * 0.4, W * 0.4].forEach((zOff) => {
      const runner = new THREE.Mesh(
        new THREE.BoxGeometry(L + 0.3, skidH, 0.18),
        oxideSkidMat
      );
      runner.position.set(0, skidH * 0.5, zOff);
      runner.castShadow = true;
      runner.receiveShadow = true;
      skidGroup.add(runner);
    });

    // End A (-X) & End B (+X) tubular tow bumper bars + gusset brackets (verified in all 4 photos)
    const bumperR = 0.055;
    const bumperY = 0.095;
    const bumperXOffset = L * 0.5 + fracTank.skidExtensionM; // +/- 6.15 m

    [-1, 1].forEach((dir) => {
      const bx = dir * bumperXOffset;
      const bumperBar = new THREE.Mesh(
        new THREE.CylinderGeometry(bumperR, bumperR, W + 0.14, 16),
        oxideSkidMat
      );
      bumperBar.rotation.x = Math.PI / 2;
      bumperBar.position.set(bx, bumperY, 0);
      bumperBar.castShadow = true;
      skidGroup.add(bumperBar);

      // End caps on bumper pipe
      [-W * 0.5 - 0.07, W * 0.5 + 0.07].forEach((capZ) => {
        const cap = new THREE.Mesh(
          new THREE.CylinderGeometry(bumperR * 1.12, bumperR * 1.12, 0.03, 12),
          darkSteelMat
        );
        cap.rotation.x = Math.PI / 2;
        cap.position.set(bx, bumperY, capZ);
        skidGroup.add(cap);
      });

      // Twin triangular-feel welded gusset arms linking tank base to bumper bar
      [-W * 0.4, W * 0.4].forEach((gz) => {
        const arm = new THREE.Mesh(
          new THREE.BoxGeometry(fracTank.skidExtensionM + 0.16, 0.11, 0.09),
          oxideSkidMat
        );
        arm.position.set(dir * (L * 0.5 + fracTank.skidExtensionM * 0.48), bumperY, gz);
        arm.castShadow = true;
        skidGroup.add(arm);
      });
    });

    fracGroup.add(skidGroup);

    // 3. Main Rectangular Multi-Bay Welded Hull (Full vs Cutaway + Internal Baffles)
    const hullGroup = new THREE.Group();
    const plateT = 0.05;

    // 3A. Full Solid Exterior Hull
    const fullHull = new THREE.Group();

    const frontWall = new THREE.Mesh(
      new THREE.PlaneGeometry(L, bodyH),
      oxideLongWallMat
    );
    frontWall.position.set(0, bodyCenterY, W * 0.5);
    frontWall.castShadow = true;
    frontWall.receiveShadow = true;
    fullHull.add(frontWall);

    const backWall = new THREE.Mesh(
      new THREE.PlaneGeometry(L, bodyH),
      oxideLongWallMat
    );
    backWall.rotation.y = Math.PI;
    backWall.position.set(0, bodyCenterY, -W * 0.5);
    backWall.castShadow = true;
    backWall.receiveShadow = true;
    fullHull.add(backWall);

    const endAWall = new THREE.Mesh(
      new THREE.PlaneGeometry(W, bodyH),
      oxideEndAMat
    );
    endAWall.rotation.y = -Math.PI / 2;
    endAWall.position.set(-L * 0.5, bodyCenterY, 0);
    endAWall.castShadow = true;
    endAWall.receiveShadow = true;
    fullHull.add(endAWall);

    const endBWall = new THREE.Mesh(
      new THREE.PlaneGeometry(W, bodyH),
      oxideEndBMat
    );
    endBWall.rotation.y = Math.PI / 2;
    endBWall.position.set(L * 0.5, bodyCenterY, 0);
    endBWall.castShadow = true;
    endBWall.receiveShadow = true;
    fullHull.add(endBWall);

    // Bottom floor plate + perimeter structural angle irons
    const floorPlate = new THREE.Mesh(
      new THREE.BoxGeometry(L, 0.04, W),
      oxidePlainMat
    );
    floorPlate.position.set(0, skidH + 0.02, 0);
    fullHull.add(floorPlate);

    // Side latch ear on front wall near End B (seen in Photo 1)
    const sideEar = new THREE.Mesh(
      new THREE.BoxGeometry(0.06, 0.18, 0.05),
      darkSteelMat
    );
    sideEar.position.set(L * 0.5 - 0.35, 1.38, W * 0.5 + 0.025);
    fullHull.add(sideEar);

    hullGroup.add(fullHull);

    // 3B. Cutaway Hull (reveals internal transverse stiffener frames & fluid volume)
    const cutHull = new THREE.Group();

    const cutBackWall = new THREE.Mesh(
      new THREE.BoxGeometry(L, bodyH, plateT),
      oxidePlainMat
    );
    cutBackWall.position.set(0, bodyCenterY, -W * 0.5 + plateT * 0.5);
    cutHull.add(cutBackWall);

    const cutFrontSkirt = new THREE.Mesh(
      new THREE.BoxGeometry(L, 0.28, plateT),
      oxidePlainMat
    );
    cutFrontSkirt.position.set(0, skidH + 0.14, W * 0.5 - plateT * 0.5);
    cutHull.add(cutFrontSkirt);

    const cutEndA = new THREE.Mesh(
      new THREE.BoxGeometry(plateT, bodyH, W),
      oxidePlainMat
    );
    cutEndA.position.set(-L * 0.5 + plateT * 0.5, bodyCenterY, 0);
    cutHull.add(cutEndA);

    const cutEndB = new THREE.Mesh(
      new THREE.BoxGeometry(plateT, bodyH, W),
      oxidePlainMat
    );
    cutEndB.position.set(L * 0.5 - plateT * 0.5, bodyCenterY, 0);
    cutHull.add(cutEndB);

    const cutFloor = new THREE.Mesh(
      new THREE.BoxGeometry(L, 0.04, W),
      darkSteelMat
    );
    cutFloor.position.set(0, skidH + 0.02, 0);
    cutHull.add(cutFloor);

    // Internal Transverse Stiffener / Baffle Bulkheads (baysCount - 1 rings across equal bays)
    const bayWidthM = L / fracTank.baysCount;
    for (let b = 1; b < fracTank.baysCount; b += 1) {
      const bx = -L * 0.5 + b * bayWidthM;
      // Top beam + side verticals + bottom sill forming internal structural ring
      const leftPost = new THREE.Mesh(
        new THREE.BoxGeometry(0.06, bodyH - 0.12, 0.16),
        darkSteelMat
      );
      leftPost.position.set(bx, bodyCenterY, -W * 0.5 + 0.11);
      cutHull.add(leftPost);

      const rightPost = new THREE.Mesh(
        new THREE.BoxGeometry(0.06, bodyH - 0.12, 0.16),
        darkSteelMat
      );
      rightPost.position.set(bx, bodyCenterY, W * 0.5 - 0.11);
      cutHull.add(rightPost);

      const topBeam = new THREE.Mesh(
        new THREE.BoxGeometry(0.07, 0.14, W - 0.14),
        darkSteelMat
      );
      topBeam.position.set(bx, H - 0.1, 0);
      cutHull.add(topBeam);

      // Sloped gusset/baffle corner web
      const lowBaffle = new THREE.Mesh(
        new THREE.BoxGeometry(0.05, 0.55, W - 0.16),
        oxideSkidMat
      );
      lowBaffle.position.set(bx, skidH + 0.28, 0);
      cutHull.add(lowBaffle);
    }

    hullGroup.add(cutHull);

    // 4. End A (-X = -5.75 m): Gooseneck Vent/Fill Pipe + ANSI Flange + Bolted Square Cleanout Manway
    const endAGroup = new THREE.Group();

    // Bolted Square Cleanout Hatch (bottom-left of End A, verified in Photo 2 & Photo 4)
    const manwayZ = -0.66;
    const manwayY = 0.50;
    const manwayFrame = new THREE.Mesh(
      new THREE.BoxGeometry(0.05, 0.58, 0.58),
      oxideSkidMat
    );
    manwayFrame.position.set(-L * 0.5 - 0.025, manwayY, manwayZ);
    endAGroup.add(manwayFrame);

    const manwayCover = new THREE.Mesh(
      new THREE.BoxGeometry(0.03, 0.46, 0.46),
      oxidePlainMat
    );
    manwayCover.position.set(-L * 0.5 - 0.05, manwayY, manwayZ);
    endAGroup.add(manwayCover);

    // Instanced perimeter bolts around the square cleanout hatch (16 bolts)
    const boltGeo = new THREE.CylinderGeometry(0.016, 0.016, 0.04, 6);
    boltGeo.rotateZ(Math.PI / 2);
    const manwayBolts = new THREE.InstancedMesh(boltGeo, darkSteelMat, 16);
    const boltCoords: Array<[number, number]> = [];
    for (let i = 0; i < 4; i += 1) {
      const t = -0.24 + i * 0.16;
      boltCoords.push([manwayY + 0.24, manwayZ + t]);
      boltCoords.push([manwayY - 0.24, manwayZ - t]);
      boltCoords.push([manwayY - t, manwayZ + 0.24]);
      boltCoords.push([manwayY + t, manwayZ - 0.24]);
    }
    boltCoords.forEach(([by, bz], idx) => {
      _dummyObj.position.set(-L * 0.5 - 0.06, by, bz);
      _dummyObj.rotation.set(0, 0, 0);
      _dummyObj.scale.set(1, 1, 1);
      _dummyObj.updateMatrix();
      manwayBolts.setMatrixAt(idx, _dummyObj.matrix);
    });
    manwayBolts.instanceMatrix.needsUpdate = true;
    manwayBolts.computeBoundingSphere();
    endAGroup.add(manwayBolts);

    // Light-gray Gooseneck Pipe rising near top center-right of End A and dropping to bottom flange
    const pipeZ = 0.26;
    const pipeCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-L * 0.5 + 0.04, H - 0.22, pipeZ),
      new THREE.Vector3(-L * 0.5 - 0.22, H - 0.15, pipeZ),
      new THREE.Vector3(-L * 0.5 - 0.28, H - 0.36, pipeZ),
      new THREE.Vector3(-L * 0.5 - 0.28, 0.62, pipeZ),
      new THREE.Vector3(-L * 0.5 - 0.38, 0.52, pipeZ),
      new THREE.Vector3(-L * 0.5 - 0.5, 0.52, pipeZ),
    ]);
    const gooseneckMesh = new THREE.Mesh(
      new THREE.TubeGeometry(pipeCurve, 36, 0.078, 14, false),
      galvPipeMat
    );
    gooseneckMesh.castShadow = true;
    endAGroup.add(gooseneckMesh);

    // Wall standoff clamp holding gooseneck pipe
    const pipeClamp = new THREE.Mesh(
      new THREE.BoxGeometry(0.28, 0.08, 0.24),
      darkSteelMat
    );
    pipeClamp.position.set(-L * 0.5 - 0.14, 1.38, pipeZ);
    endAGroup.add(pipeClamp);

    // Circular ANSI End Flange
    const flangeDisc = new THREE.Mesh(
      new THREE.CylinderGeometry(0.15, 0.15, 0.04, 20),
      galvPipeMat
    );
    flangeDisc.rotation.z = Math.PI / 2;
    flangeDisc.position.set(-L * 0.5 - 0.51, 0.52, pipeZ);
    endAGroup.add(flangeDisc);

    // 8 instanced flange bolts
    const flangeBoltGeo = new THREE.CylinderGeometry(0.012, 0.012, 0.05, 6);
    flangeBoltGeo.rotateZ(Math.PI / 2);
    const flangeBolts = new THREE.InstancedMesh(flangeBoltGeo, darkSteelMat, 8);
    for (let i = 0; i < 8; i += 1) {
      const ang = (i / 8) * Math.PI * 2;
      _dummyObj.position.set(
        -L * 0.5 - 0.515,
        0.52 + Math.cos(ang) * 0.115,
        pipeZ + Math.sin(ang) * 0.115
      );
      _dummyObj.rotation.set(0, 0, 0);
      _dummyObj.scale.set(1, 1, 1);
      _dummyObj.updateMatrix();
      flangeBolts.setMatrixAt(i, _dummyObj.matrix);
    }
    flangeBolts.instanceMatrix.needsUpdate = true;
    flangeBolts.computeBoundingSphere();
    endAGroup.add(flangeBolts);

    hullGroup.add(endAGroup);

    // 5. End B (+X = +5.75 m): Safety-Yellow Vertical Ladder + Roof Loop Grab-Rails + Discharge Valve
    const endBGroup = new THREE.Group();

    const ladderZ1 = -0.02;
    const ladderZ2 = 0.46;
    const ladderX = L * 0.5 + 0.18;
    const ladderBottomY = 0.24;

    // Two side rails curving gracefully up and over the roof deck (matching Photos 1 & 3)
    [ladderZ1, ladderZ2].forEach((lz) => {
      const railCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(ladderX, ladderBottomY, lz),
        new THREE.Vector3(ladderX, H - 0.05, lz),
        new THREE.Vector3(ladderX, H + 0.34, lz),
        new THREE.Vector3(L * 0.5 - 0.04, H + 0.36, lz),
        new THREE.Vector3(L * 0.5 - 0.34, H + 0.02, lz),
      ]);
      const railMesh = new THREE.Mesh(
        new THREE.TubeGeometry(railCurve, 28, 0.024, 10, false),
        safetyYellowMat
      );
      railMesh.castShadow = true;
      endBGroup.add(railMesh);
    });

    // Top cross bar uniting loop rails
    const topLoopCross = new THREE.Mesh(
      new THREE.CylinderGeometry(0.022, 0.022, ladderZ2 - ladderZ1, 10),
      safetyYellowMat
    );
    topLoopCross.rotation.x = Math.PI / 2;
    topLoopCross.position.set(ladderX - 0.02, H + 0.35, (ladderZ1 + ladderZ2) * 0.5);
    endBGroup.add(topLoopCross);

    // 8 Instanced yellow rungs + 4 standoff mounting brackets
    const rungCount = 8;
    const rungGeo = new THREE.CylinderGeometry(0.017, 0.017, ladderZ2 - ladderZ1, 8);
    rungGeo.rotateX(Math.PI / 2);
    const ladderRungs = new THREE.InstancedMesh(rungGeo, safetyYellowMat, rungCount);
    for (let r = 0; r < rungCount; r += 1) {
      const ry = ladderBottomY + 0.16 + r * 0.27;
      _dummyObj.position.set(ladderX, ry, (ladderZ1 + ladderZ2) * 0.5);
      _dummyObj.rotation.set(0, 0, 0);
      _dummyObj.scale.set(1, 1, 1);
      _dummyObj.updateMatrix();
      ladderRungs.setMatrixAt(r, _dummyObj.matrix);
    }
    ladderRungs.instanceMatrix.needsUpdate = true;
    ladderRungs.computeBoundingSphere();
    endBGroup.add(ladderRungs);

    [0.45, 2.05].forEach((by) => {
      [ladderZ1, ladderZ2].forEach((lz) => {
        const bracket = new THREE.Mesh(
          new THREE.BoxGeometry(0.18, 0.04, 0.04),
          safetyYellowMat
        );
        bracket.position.set(L * 0.5 + 0.09, by, lz);
        endBGroup.add(bracket);
      });
    });

    // Bottom-right Discharge / Drain Valve + Camlock Coupler (verified in Photo 3)
    const valveZ = -0.68;
    const valveY = 0.44;
    const valvePipe = new THREE.Mesh(
      new THREE.CylinderGeometry(0.07, 0.07, 0.28, 16),
      darkSteelMat
    );
    valvePipe.rotation.z = Math.PI / 2;
    valvePipe.position.set(L * 0.5 + 0.14, valveY, valveZ);
    endBGroup.add(valvePipe);

    const valveBody = new THREE.Mesh(
      new THREE.BoxGeometry(0.12, 0.17, 0.17),
      darkSteelMat
    );
    valveBody.position.set(L * 0.5 + 0.25, valveY, valveZ);
    endBGroup.add(valveBody);

    const valveLever = new THREE.Mesh(
      new THREE.BoxGeometry(0.04, 0.04, 0.22),
      valveRedMat
    );
    valveLever.position.set(L * 0.5 + 0.25, valveY + 0.11, valveZ + 0.06);
    endBGroup.add(valveLever);

    const camlockEnd = new THREE.Mesh(
      new THREE.CylinderGeometry(0.085, 0.085, 0.09, 16),
      galvPipeMat
    );
    camlockEnd.rotation.z = Math.PI / 2;
    camlockEnd.position.set(L * 0.5 + 0.34, valveY, valveZ);
    endBGroup.add(camlockEnd);

    hullGroup.add(endBGroup);
    fracGroup.add(hullGroup);

    // 6. Internal Fluid Volume Box + Meniscus Surface Line (scales along Y with fillPct)
    const fluidMesh = new THREE.Mesh(
      new THREE.BoxGeometry(L - 0.14, 1, W - 0.16),
      fluidMat
    );
    fluidMesh.position.y = skidH + 0.5;
    fracGroup.add(fluidMesh);

    const meniscusMat = new THREE.MeshBasicMaterial({
      color: '#fcd34d',
      transparent: true,
      opacity: 0.85,
      side: THREE.DoubleSide,
    });
    const meniscusPlane = new THREE.Mesh(
      new THREE.PlaneGeometry(L - 0.14, W - 0.16),
      meniscusMat
    );
    meniscusPlane.rotation.x = -Math.PI / 2;
    fracGroup.add(meniscusPlane);

    // 7. Roof Assembly (Top Deck + 2 Hinged Inspection Hatches + Circular Weld Patch)
    const roofGroup = new THREE.Group();
    const roofDeck = new THREE.Mesh(
      new THREE.BoxGeometry(L + 0.06, 0.045, W + 0.06),
      oxideRoofMat
    );
    roofDeck.position.y = 0;
    roofDeck.castShadow = true;
    roofDeck.receiveShadow = true;
    roofGroup.add(roofDeck);

    // 2 Raised Square Hinged Inspection Hatches along back edge (-Z), matching Photos 1, 2, 4
    const hatchZ = -(W * 0.5 - 0.64);
    [-(L * 0.5 - 0.75), L * 0.5 - 0.85].forEach((hx) => {
      const collar = new THREE.Mesh(
        new THREE.BoxGeometry(0.56, 0.07, 0.56),
        oxideSkidMat
      );
      collar.position.set(hx, 0.05, hatchZ);
      collar.castShadow = true;
      roofGroup.add(collar);

      const lid = new THREE.Mesh(
        new THREE.BoxGeometry(0.60, 0.03, 0.60),
        oxidePlainMat
      );
      lid.position.set(hx, 0.095, hatchZ);
      lid.castShadow = true;
      roofGroup.add(lid);

      const latch = new THREE.Mesh(
        new THREE.BoxGeometry(0.06, 0.04, 0.12),
        darkSteelMat
      );
      latch.position.set(hx, 0.115, hatchZ + 0.29);
      roofGroup.add(latch);
    });

    // Circular roof patch near End B ladder corner (verified in Photo 1 & Photo 3)
    const roofPatch = new THREE.Mesh(
      new THREE.CylinderGeometry(0.32, 0.33, 0.025, 24),
      oxideSkidMat
    );
    roofPatch.position.set(L * 0.5 - 0.45, 0.03, 0.48);
    roofGroup.add(roofPatch);

    fracGroup.add(roofGroup);

    // 8. 3D CAD Dimension Lines & Floating Sprites (L = 11.50 m, A = 2.40 m, H = 2.40 m)
    const dimGroup = new THREE.Group();
    const dimLenMat = new THREE.LineBasicMaterial({ color: '#38bdf8' });
    const dimWidthMat = new THREE.LineBasicMaterial({ color: '#fbbf24' });
    const dimHeightMat = new THREE.LineBasicMaterial({ color: '#34d399' });

    // Length (L = 11.50 m) above roof
    const yDimLen = H + 0.95;
    const lenLines = new THREE.LineSegments(
      new THREE.BufferGeometry().setFromPoints([
        new THREE.Vector3(-L * 0.5, yDimLen, 0),
        new THREE.Vector3(L * 0.5, yDimLen, 0),
        new THREE.Vector3(-L * 0.5, H + 0.1, 0),
        new THREE.Vector3(-L * 0.5, yDimLen + 0.25, 0),
        new THREE.Vector3(L * 0.5, H + 0.1, 0),
        new THREE.Vector3(L * 0.5, yDimLen + 0.25, 0),
      ]),
      dimLenMat
    );
    dimGroup.add(lenLines);

    const lenSprite = createDimensionSprite(
      `L = ${L.toFixed(2)} m`,
      '#38bdf8',
      maxAnisotropy
    );
    lenSprite.position.set(0, yDimLen + 0.65, 0);
    lenSprite.scale.set(2.8, 0.64, 1);
    dimGroup.add(lenSprite);

    // Width (A = 2.40 m) at ground level front-right
    const xDimW = L * 0.5 + 1.05;
    const wLines = new THREE.LineSegments(
      new THREE.BufferGeometry().setFromPoints([
        new THREE.Vector3(xDimW, 0.05, -W * 0.5),
        new THREE.Vector3(xDimW, 0.05, W * 0.5),
        new THREE.Vector3(L * 0.5 + 0.45, 0.05, -W * 0.5),
        new THREE.Vector3(xDimW + 0.25, 0.05, -W * 0.5),
        new THREE.Vector3(L * 0.5 + 0.45, 0.05, W * 0.5),
        new THREE.Vector3(xDimW + 0.25, 0.05, W * 0.5),
      ]),
      dimWidthMat
    );
    dimGroup.add(wLines);

    const widthSprite = createDimensionSprite(
      `A = ${W.toFixed(2)} m`,
      '#fbbf24',
      maxAnisotropy
    );
    widthSprite.position.set(xDimW + 1.25, 0.5, 0);
    widthSprite.scale.set(2.6, 0.6, 1);
    dimGroup.add(widthSprite);

    // Height (H = 2.40 m) along front-left corner
    const xDimH = -L * 0.5 - 1.05;
    const zDimH = W * 0.5 + 0.35;
    const hLines = new THREE.LineSegments(
      new THREE.BufferGeometry().setFromPoints([
        new THREE.Vector3(xDimH, 0, zDimH),
        new THREE.Vector3(xDimH, H, zDimH),
        new THREE.Vector3(-L * 0.5, 0, zDimH),
        new THREE.Vector3(xDimH - 0.25, 0, zDimH),
        new THREE.Vector3(-L * 0.5, H, zDimH),
        new THREE.Vector3(xDimH - 0.25, H, zDimH),
      ]),
      dimHeightMat
    );
    dimGroup.add(hLines);

    const heightSprite = createDimensionSprite(
      `H = ${H.toFixed(2)} m`,
      '#34d399',
      maxAnisotropy
    );
    heightSprite.position.set(xDimH - 1.25, H * 0.5, zDimH);
    heightSprite.scale.set(2.6, 0.6, 1);
    dimGroup.add(heightSprite);

    fracGroup.add(dimGroup);

    // OrbitControls & Camera Presets
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.06;
    controls.maxPolarAngle = Math.PI * 0.495;
    controls.minDistance = 3.2;
    controls.maxDistance = maxDim * 3.6;

    const getPresetVectors = (preset: FracCameraPresetId) => {
      const midY = H * 0.48;
      if (preset === 'side') {
        return {
          pos: new THREE.Vector3(0, midY * 1.15, maxDim * 1.15),
          target: new THREE.Vector3(0, midY, 0),
        };
      }
      if (preset === 'endA') {
        return {
          pos: new THREE.Vector3(-L * 0.98, H * 0.85, W * 1.15),
          target: new THREE.Vector3(-L * 0.38, midY, 0),
        };
      }
      if (preset === 'endB') {
        return {
          pos: new THREE.Vector3(L * 0.98, H * 0.85, W * 1.15),
          target: new THREE.Vector3(L * 0.38, midY, 0),
        };
      }
      if (preset === 'top') {
        return {
          pos: new THREE.Vector3(0, maxDim * 1.32, 0.01),
          target: new THREE.Vector3(0, midY * 0.5, 0),
        };
      }
      // Default Isometric matching Photo 1 panoramic perspective
      return {
        pos: new THREE.Vector3(-L * 0.66, H * 2.25, maxDim * 0.95),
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

    let frameId = 0;
    let disposed = false;
    let renderBusy = false;
    let renderDirty = false;
    let cameraTransitionActive = false;
    let currentExplode = 0;
    let currentFluidRatio = uiStateRef.current.fillPct / 100;
    let currentRotateSpeed = uiStateRef.current.autoRotate && !isSoftwareGl ? 0.68 : 0;
    let lightPhaseRad = 0.4;
    let userDragging = false;
    let lastTimeMs = performance.now();

    const syncStaticToggles = () => {
      const st = uiStateRef.current;
      const showFluid = st.cutawayMode || st.explodedView;
      fullHull.visible = !st.cutawayMode;
      cutHull.visible = st.cutawayMode;
      fluidMesh.visible = showFluid;
      meniscusPlane.visible = showFluid;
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

        // Exploded assembly separation across skid, hull, piping, ladder, and roof
        const sep = currentExplode * 1.15;
        hullGroup.position.y = sep * 0.45;
        endAGroup.position.x = -sep * 0.65;
        endBGroup.position.x = sep * 0.65;
        roofGroup.position.y = H + sep * 1.25;

        const usableFluidH = Math.max(0.14, (bodyH - 0.12) * currentFluidRatio);
        fluidMesh.scale.set(1, usableFluidH, 1);
        fluidMesh.position.y = skidH + 0.05 + sep * 0.45 + usableFluidH * 0.5;
        meniscusPlane.position.y = skidH + 0.05 + sep * 0.45 + usableFluidH + 0.008;

        const presetSpec = FRAC_LIGHTING_PRESETS[st.lightingMode];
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

        const lightDynamicsActive = st.dynamicLighting && !isSoftwareGl;
        if (lightDynamicsActive) {
          lightPhaseRad += dt * 0.45;
          keyLight.position.set(
            Math.cos(lightPhaseRad * 0.42 + 0.7) * 14,
            12 + Math.sin(lightPhaseRad * 0.35) * 2.5,
            Math.sin(lightPhaseRad * 0.42 + 0.7) * 13
          );
          keyLight.intensity = THREE.MathUtils.damp(
            keyLight.intensity,
            presetSpec.keyIntensity * (1 + Math.sin(lightPhaseRad * 0.7) * 0.08),
            5,
            dt
          );
          accentOrbitLight.position.set(
            Math.cos(lightPhaseRad) * (L * 0.78),
            H * (1.2 + Math.sin(lightPhaseRad * 1.3) * 0.32),
            Math.sin(lightPhaseRad) * (W * 2.6)
          );
          accentOrbitLight.intensity = THREE.MathUtils.damp(
            accentOrbitLight.intensity,
            presetSpec.accentIntensity * (1.6 + Math.sin(lightPhaseRad * 1.5) * 0.35),
            5,
            dt
          );
          coolBounceLight.position.set(
            Math.cos(lightPhaseRad + Math.PI) * (L * 0.72),
            H * 0.85,
            Math.sin(lightPhaseRad + Math.PI) * (W * 2.4)
          );
          coolBounceLight.intensity = THREE.MathUtils.damp(
            coolBounceLight.intensity,
            st.lightingMode === 'nocturno' ? 2.4 : 1.0,
            4.5,
            dt
          );
        } else {
          keyLight.intensity = THREE.MathUtils.damp(keyLight.intensity, presetSpec.keyIntensity, 4.5, dt);
          accentOrbitLight.intensity = THREE.MathUtils.damp(accentOrbitLight.intensity, presetSpec.accentIntensity * 1.1, 4.5, dt);
          coolBounceLight.intensity = THREE.MathUtils.damp(coolBounceLight.intensity, 0.8, 4.5, dt);
        }

        const targetRotateSpeed = st.autoRotate && !isSoftwareGl && !userDragging ? 0.68 : 0;
        currentRotateSpeed = THREE.MathUtils.damp(currentRotateSpeed, targetRotateSpeed, 3.2, dt);
        controls.autoRotate = !isSoftwareGl && currentRotateSpeed > 0.01 && !userDragging;
        controls.autoRotateSpeed = currentRotateSpeed;

        const lightingStillSettling =
          Math.abs(hemiLight.intensity - presetSpec.hemiIntensity) > 0.01 ||
          Math.abs(renderer.toneMappingExposure - presetSpec.exposure) > 0.005 ||
          Math.abs(currentRotateSpeed - targetRotateSpeed) > 0.01;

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
          if (_targetVec.lengthSq() < 0.015) {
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

    textureReadyRerender = requestRender;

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
      applyPreset: (preset: FracCameraPresetId) => {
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
  }, [fracTank]);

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
          <span className="font-mono font-extrabold text-amber-300">{fracTank.displayCode}</span>
          <span className="text-slate-500">·</span>
          <span className="font-semibold text-white">{fracTank.baysCount} Paños Soldados · Patín</span>
          <span className="text-slate-500">·</span>
          <span className="font-semibold text-sky-300">Asoc. {fracTank.linkedTankId}</span>
        </div>
        <div className="mt-0.5 font-mono text-[11px] text-slate-300 tabular-nums">
          L {fracTank.lengthM.toFixed(2)}m · A {fracTank.widthM.toFixed(2)}m · H {fracTank.heightM.toFixed(2)}m ·{' '}
          {fracTank.volumeBarrels.toLocaleString('es-VE', { maximumFractionDigits: 2 })} Bbl
        </div>
      </div>

      {/* Top-Right Fullscreen Toggle */}
      <button
        type="button"
        onClick={toggleFullscreen}
        aria-label={isFullscreen ? 'Salir de pantalla completa 3D' : 'Ver Frac Tank 3D en pantalla completa'}
        className="absolute right-3 top-3 z-10 inline-flex min-h-[36px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-700/90 bg-slate-950/90 px-3 py-1.5 text-xs font-semibold text-slate-100 shadow-lg transition-colors hover:border-amber-500 hover:bg-amber-700"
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
              El contexto gráfico se interrumpió temporalmente. Cambie a Plano 2D o vuelva a abrir el modelo.
            </p>
          </div>
        </div>
      )}

      {/* Collapsible Unified Bottom Control Dock (Zero Center Occlusion, No backdrop-blur) */}
      <div className="pointer-events-none absolute inset-x-0 bottom-2.5 z-10 flex flex-col items-center px-2.5">
        <button
          type="button"
          onClick={() => setHudExpanded((v) => !v)}
          className="pointer-events-auto mb-1 inline-flex items-center gap-1 rounded-md border border-slate-700/80 bg-slate-950/90 px-2.5 py-0.5 text-[10px] font-semibold text-slate-300 transition-colors hover:border-amber-500 hover:text-white"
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
                  { id: 'side', label: 'Lateral' },
                  { id: 'endA', label: 'Cabezal A' },
                  { id: 'endB', label: 'Cabezal B' },
                  { id: 'top', label: 'Planta' },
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
                      ? 'bg-amber-600 text-white'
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
                title="Mostrar mamparas internas y nivel de lodo/fluido"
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
                title="Separar subconjuntos (Patín, Cabezales, Techo)"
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
                    const idx = FRAC_LIGHTING_ORDER.indexOf(curr);
                    return FRAC_LIGHTING_ORDER[(idx + 1) % FRAC_LIGHTING_ORDER.length];
                  })
                }
                title="Cambiar ambiente de iluminación 3D (Estudio / Solar / Inspección / Nocturno)"
                className="inline-flex items-center gap-1 whitespace-nowrap rounded-md bg-slate-800/90 px-2 py-1 text-[11px] font-semibold text-amber-200 transition-colors hover:bg-slate-700 hover:text-white"
              >
                <Sun className="h-3 w-3" />
                <span>{FRAC_LIGHTING_PRESETS[lightingMode].label}</span>
              </button>

              {!isSoftGl && (
                <button
                  type="button"
                  onClick={() => setDynamicLighting((v) => !v)}
                  aria-pressed={dynamicLighting}
                  title="Activar barrido de iluminación dinámica sobre paños y patín"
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
                      ? 'bg-amber-700 text-white'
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
                aria-label="Nivel de llenado del Frac Tank en 3D"
                className="h-1.5 w-16 cursor-pointer accent-amber-500 sm:w-20"
              />
              <span className="min-w-[3.1rem] text-right font-bold text-amber-300">{fillPct}%</span>
            </label>
          </div>
        )}
      </div>
    </div>
  );
}
