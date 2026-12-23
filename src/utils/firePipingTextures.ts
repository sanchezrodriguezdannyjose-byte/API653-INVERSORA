import * as THREE from 'three';

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  return [c, ctx];
}

// Deterministic pseudo-random generator for reproducible procedural textures
function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function finalizeTexture(
  canvas: HTMLCanvasElement,
  isColor: boolean,
  anisotropy: number,
  repeatX = 1,
  repeatY = 1,
  wrapMode: THREE.Wrapping = THREE.RepeatWrapping
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.wrapS = wrapMode;
  tex.wrapT = wrapMode;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = Math.max(1, anisotropy);
  tex.needsUpdate = true;
  return tex;
}

export interface ProceduralTexturePack {
  pipeRustColor: THREE.CanvasTexture;
  pipeRustBump: THREE.CanvasTexture;
  pipeRustRough: THREE.CanvasTexture;
  valveCreamColor: THREE.CanvasTexture;
  valveCreamBump: THREE.CanvasTexture;
  concreteColor: THREE.CanvasTexture;
  concreteBump: THREE.CanvasTexture;
  concreteRough: THREE.CanvasTexture;
  dikeFloorColor: THREE.CanvasTexture;
  dikeFloorBump: THREE.CanvasTexture;
  grassBermsColor: THREE.CanvasTexture;
  asphaltColor: THREE.CanvasTexture;
  asphaltBump: THREE.CanvasTexture;
  tankShellColor: THREE.CanvasTexture;
  tankShellBump: THREE.CanvasTexture;
  tankShellRough: THREE.CanvasTexture;
  sphereShellColor: THREE.CanvasTexture;
  gaugeDialColor: THREE.CanvasTexture;
  anacoPlateColor: THREE.CanvasTexture;
  madeInVzlaColor: THREE.CanvasTexture;
  v86StencilColor: THREE.CanvasTexture;
  tagPlateColor: THREE.CanvasTexture;
  yellowTapeColor: THREE.CanvasTexture;
  galvSteelColor: THREE.CanvasTexture;
  skyDomeColor: THREE.CanvasTexture;
  contactShadowAlpha: THREE.CanvasTexture;
  disposeAll: () => void;
}

export function createFirePipingTextures(maxAnisotropy: number): ProceduralTexturePack {
  const all: THREE.Texture[] = [];
  const track = (t: THREE.CanvasTexture) => {
    all.push(t);
    return t;
  };

  // 1. Heavily weathered oxide-red peeling steel pipe (close match to field photos)
  const [pipeC, pCtx] = makeCanvas(512, 512);
  const [pipeB, pbCtx] = makeCanvas(512, 512);
  const [pipeR, prCtx] = makeCanvas(512, 512);
  const randP = mulberry32(101);

  pCtx.fillStyle = '#ad6852';
  pCtx.fillRect(0, 0, 512, 512);
  pbCtx.fillStyle = '#888888';
  pbCtx.fillRect(0, 0, 512, 512);
  prCtx.fillStyle = '#d4d4d4';
  prCtx.fillRect(0, 0, 512, 512);

  // Broad sun-bleached terracotta/oxide mottling
  for (let i = 0; i < 820; i++) {
    const x = randP() * 512;
    const y = randP() * 512;
    const r = 6 + randP() * 28;
    const palette = ['#b8735b', '#93523f', '#a66b57', '#784435', '#c58068', '#995742'];
    pCtx.fillStyle = palette[Math.floor(randP() * palette.length)];
    pCtx.globalAlpha = 0.18 + randP() * 0.25;
    pCtx.beginPath();
    pCtx.ellipse(x, y, r, r * (0.4 + randP() * 0.85), randP() * Math.PI, 0, Math.PI * 2);
    pCtx.fill();
  }

  // Deep rust pitting patches + lifted peeling paint chips with raised shadow rims
  for (let i = 0; i < 360; i++) {
    const x = randP() * 512;
    const y = randP() * 512;
    const rw = 3 + randP() * 16;
    const rh = 2.5 + randP() * 12;
    const rot = randP() * Math.PI;
    const kind = randP();
    if (kind > 0.62) {
      // Bright peeling orange/red paint flake with dark undercut shadow
      pCtx.globalAlpha = 0.55;
      pCtx.fillStyle = '#402119';
      pCtx.beginPath();
      pCtx.ellipse(x + 1.5, y + 1.8, rw, rh, rot, 0, Math.PI * 2);
      pCtx.fill();

      pCtx.globalAlpha = 0.88;
      pCtx.fillStyle = randP() > 0.45 ? '#c86048' : '#da8e6c';
      pCtx.beginPath();
      pCtx.ellipse(x, y, rw * 0.92, rh * 0.92, rot, 0, Math.PI * 2);
      pCtx.fill();

      pbCtx.fillStyle = '#e8e8e8';
      pbCtx.beginPath();
      pbCtx.ellipse(x, y, rw * 0.92, rh * 0.92, rot, 0, Math.PI * 2);
      pbCtx.fill();

      prCtx.fillStyle = '#a8a8a8';
      prCtx.beginPath();
      prCtx.ellipse(x, y, rw * 0.92, rh * 0.92, rot, 0, Math.PI * 2);
      prCtx.fill();
    } else if (kind > 0.25) {
      // Deep oxide rust pit
      pCtx.globalAlpha = 0.72;
      pCtx.fillStyle = randP() > 0.4 ? '#5a2f22' : '#7b3922';
      pCtx.beginPath();
      pCtx.ellipse(x, y, rw, rh, rot, 0, Math.PI * 2);
      pCtx.fill();

      pbCtx.fillStyle = '#2c2c2c';
      pbCtx.beginPath();
      pbCtx.ellipse(x, y, rw, rh, rot, 0, Math.PI * 2);
      pbCtx.fill();

      prCtx.fillStyle = '#f5f5f5';
      prCtx.beginPath();
      prCtx.ellipse(x, y, rw, rh, rot, 0, Math.PI * 2);
      prCtx.fill();
    } else {
      // Subtle grey-green pale tropical lichen / primer speckles seen in photos
      pCtx.globalAlpha = 0.58;
      pCtx.fillStyle = randP() > 0.45 ? '#d0ccb0' : '#9aa188';
      pCtx.beginPath();
      pCtx.ellipse(x, y, rw * 0.55, rh * 0.5, rot, 0, Math.PI * 2);
      pCtx.fill();
      pbCtx.fillStyle = '#bdbdbd';
      pbCtx.beginPath();
      pbCtx.ellipse(x, y, rw * 0.55, rh * 0.5, rot, 0, Math.PI * 2);
      pbCtx.fill();
    }
  }

  // Fine rust micro-grit
  pCtx.globalAlpha = 0.42;
  for (let i = 0; i < 950; i++) {
    const x = randP() * 512;
    const y = randP() * 512;
    const s = 1 + randP() * 2.5;
    pCtx.fillStyle = randP() > 0.5 ? '#3e2119' : '#d2a28c';
    pCtx.fillRect(x, y, s, s);
    pbCtx.fillStyle = randP() > 0.5 ? '#505050' : '#bcbcbc';
    pbCtx.fillRect(x, y, s, s);
  }
  pCtx.globalAlpha = 1;

  // 2. Weathered cream/off-white gate valve paint with grease & rust chips
  const [vcC, vcCtx] = makeCanvas(256, 256);
  const [vcB, vcbCtx] = makeCanvas(256, 256);
  const randV = mulberry32(202);
  vcCtx.fillStyle = '#e5dfcb';
  vcCtx.fillRect(0, 0, 256, 256);
  vcbCtx.fillStyle = '#969696';
  vcbCtx.fillRect(0, 0, 256, 256);

  for (let i = 0; i < 360; i++) {
    const x = randV() * 256;
    const y = randV() * 256;
    const r = 2 + randV() * 11;
    const roll = randV();
    if (roll > 0.85) {
      // Exposed cast rust chip
      vcCtx.fillStyle = '#7c482e';
      vcCtx.globalAlpha = 0.62;
      vcCtx.beginPath();
      vcCtx.ellipse(x, y, r, r * 0.65, randV() * Math.PI, 0, Math.PI * 2);
      vcCtx.fill();
      vcbCtx.fillStyle = '#404040';
      vcbCtx.beginPath();
      vcbCtx.ellipse(x, y, r * 0.8, r * 0.55, 0, 0, Math.PI * 2);
      vcbCtx.fill();
    } else if (roll > 0.68) {
      // Yellowish grease/grime streak
      vcCtx.fillStyle = '#bfb189';
      vcCtx.globalAlpha = 0.28;
      vcCtx.beginPath();
      vcCtx.ellipse(x, y, r * 0.8, r * 1.4, 0, 0, Math.PI * 2);
      vcCtx.fill();
    } else {
      vcCtx.fillStyle = roll > 0.35 ? '#d4ccb4' : '#f1ecdc';
      vcCtx.globalAlpha = 0.28;
      vcCtx.beginPath();
      vcCtx.arc(x, y, r, 0, Math.PI * 2);
      vcCtx.fill();
    }
  }
  vcCtx.globalAlpha = 1;

  // 3. Weathered concrete dike wall & pedestals (rain streaks + joints + mossy base)
  const [conC, conCtx] = makeCanvas(512, 512);
  const [conB, conbCtx] = makeCanvas(512, 512);
  const [conR, conrCtx] = makeCanvas(512, 512);
  const randC = mulberry32(303);
  conCtx.fillStyle = '#75746e';
  conCtx.fillRect(0, 0, 512, 512);
  conbCtx.fillStyle = '#808080';
  conbCtx.fillRect(0, 0, 512, 512);
  conrCtx.fillStyle = '#e6e6e6';
  conrCtx.fillRect(0, 0, 512, 512);

  // Subtle concrete panel expansion seams
  conCtx.strokeStyle = 'rgba(42,41,38,0.45)';
  conCtx.lineWidth = 3;
  conbCtx.strokeStyle = '#383838';
  conbCtx.lineWidth = 4;
  for (let x = 128; x < 512; x += 128) {
    conCtx.beginPath();
    conCtx.moveTo(x, 0);
    conCtx.lineTo(x, 512);
    conCtx.stroke();
    conbCtx.beginPath();
    conbCtx.moveTo(x, 0);
    conbCtx.lineTo(x, 512);
    conbCtx.stroke();
  }

  for (let i = 0; i < 1400; i++) {
    const x = randC() * 512;
    const y = randC() * 512;
    const w = 2 + randC() * 14;
    const h = 3 + randC() * 28;
    const bright = randC() > 0.5;
    conCtx.fillStyle = bright ? '#98968e' : '#52524c';
    conCtx.globalAlpha = 0.14 + randC() * 0.14;
    conCtx.fillRect(x, y, w, h);
    conbCtx.fillStyle = bright ? '#a4a4a4' : '#5c5c5c';
    conbCtx.fillRect(x, y, w, h);
  }
  // Dark tropical rain runoff streaks down slope
  for (let i = 0; i < 110; i++) {
    const x = randC() * 512;
    const g = conCtx.createLinearGradient(x, 0, x, 512);
    g.addColorStop(0, 'rgba(38,40,34,0.34)');
    g.addColorStop(0.55, 'rgba(52,51,44,0.16)');
    g.addColorStop(1, 'rgba(40,48,30,0.36)');
    conCtx.fillStyle = g;
    conCtx.globalAlpha = 0.52;
    conCtx.fillRect(x, 0, 2 + randC() * 9, 512);
  }
  // Light aggregate grit
  for (let i = 0; i < 1600; i++) {
    const x = randC() * 512;
    const y = randC() * 512;
    conCtx.fillStyle = randC() > 0.5 ? '#c6c3b8' : '#3d3c37';
    conCtx.globalAlpha = 0.28;
    conCtx.fillRect(x, y, 2, 2);
  }
  conCtx.globalAlpha = 1;

  // 4. Sandy compacted soil + patchy tropical grass dike floor
  const [flC, flCtx] = makeCanvas(512, 512);
  const [flB, flbCtx] = makeCanvas(512, 512);
  const randF = mulberry32(404);
  flCtx.fillStyle = '#c4b69e';
  flCtx.fillRect(0, 0, 512, 512);
  flbCtx.fillStyle = '#7e7e7e';
  flbCtx.fillRect(0, 0, 512, 512);

  for (let i = 0; i < 1700; i++) {
    const x = randF() * 512;
    const y = randF() * 512;
    const r = 3 + randF() * 20;
    const isGrass = randF() > 0.72;
    flCtx.fillStyle = isGrass
      ? randF() > 0.5
        ? '#586f3c'
        : '#738549'
      : randF() > 0.5
        ? '#d4c6af'
        : '#a1927a';
    flCtx.globalAlpha = isGrass ? 0.58 : 0.3;
    flCtx.beginPath();
    flCtx.ellipse(x, y, r, r * (0.45 + randF() * 0.65), randF() * Math.PI, 0, Math.PI * 2);
    flCtx.fill();
    flbCtx.fillStyle = isGrass ? '#b2b2b2' : '#6a6a6a';
    flbCtx.beginPath();
    flbCtx.ellipse(x, y, r * 0.6, r * 0.5, 0, 0, Math.PI * 2);
    flbCtx.fill();
  }
  // Small pebbles
  flCtx.globalAlpha = 0.55;
  for (let i = 0; i < 500; i++) {
    const x = randF() * 512;
    const y = randF() * 512;
    flCtx.fillStyle = randF() > 0.5 ? '#8f8474' : '#e2dac8';
    flCtx.fillRect(x, y, 2 + randF() * 3, 2);
  }
  flCtx.globalAlpha = 1;

  // 5. Lush tropical grass strip along dike crest
  const [grC, grCtx] = makeCanvas(512, 512);
  const randG = mulberry32(505);
  grCtx.fillStyle = '#4e6c2f';
  grCtx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 160; i++) {
    const x = randG() * 512;
    const y = randG() * 512;
    grCtx.fillStyle = randG() > 0.5 ? 'rgba(128,118,86,0.32)' : 'rgba(62,88,36,0.4)';
    grCtx.beginPath();
    grCtx.arc(x, y, 14 + randG() * 26, 0, Math.PI * 2);
    grCtx.fill();
  }
  for (let i = 0; i < 3600; i++) {
    const x = randG() * 512;
    const y = randG() * 512;
    grCtx.strokeStyle =
      randG() > 0.6 ? '#749843' : randG() > 0.3 ? '#395520' : '#8da555';
    grCtx.lineWidth = 1 + randG() * 1.8;
    grCtx.globalAlpha = 0.72;
    grCtx.beginPath();
    grCtx.moveTo(x, y);
    grCtx.lineTo(x + (randG() - 0.5) * 7, y - 5 - randG() * 10);
    grCtx.stroke();
  }
  grCtx.globalAlpha = 1;

  // 6. Sun-bleached weathered asphalt walkway along berm exterior
  const [asC, asCtx] = makeCanvas(256, 256);
  const [asB, asbCtx] = makeCanvas(256, 256);
  const randA = mulberry32(606);
  asCtx.fillStyle = '#97958e';
  asCtx.fillRect(0, 0, 256, 256);
  asbCtx.fillStyle = '#808080';
  asbCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 4200; i++) {
    const x = randA() * 256;
    const y = randA() * 256;
    const v = 100 + Math.floor(randA() * 90);
    asCtx.fillStyle = `rgb(${v},${v - 1},${v - 6})`;
    asCtx.fillRect(x, y, 1.5 + randA() * 1.5, 1.5 + randA() * 1.5);
    const bv = 60 + Math.floor(randA() * 135);
    asbCtx.fillStyle = `rgb(${bv},${bv},${bv})`;
    asbCtx.fillRect(x, y, 2, 2);
  }

  // 7. Tank T-23-01 shell (authentic vertical rust streaks + staggered weld courses + blue bottom band + stencil)
  const [tkC, tkCtx] = makeCanvas(1024, 512);
  const [tkB, tkbCtx] = makeCanvas(1024, 512);
  const [tkR, tkrCtx] = makeCanvas(1024, 512);
  const randT = mulberry32(707);
  tkCtx.fillStyle = '#e5dcc8';
  tkCtx.fillRect(0, 0, 1024, 512);
  tkbCtx.fillStyle = '#808080';
  tkbCtx.fillRect(0, 0, 1024, 512);
  tkrCtx.fillStyle = '#bebebe';
  tkrCtx.fillRect(0, 0, 1024, 512);

  // Horizontal & staggered vertical API 650 plate weld courses
  const courses = 8;
  for (let c = 0; c < courses; c++) {
    const y = (c / courses) * 512;
    const courseH = 512 / courses;
    if (c > 0) {
      tkCtx.fillStyle = 'rgba(84,48,26,0.52)';
      tkCtx.fillRect(0, y - 1.5, 1024, 3);
      tkbCtx.fillStyle = '#b6b6b6';
      tkbCtx.fillRect(0, y - 1.5, 1024, 3);
    }
    const offset = c % 2 === 0 ? 0 : 64;
    for (let x = offset; x < 1024; x += 128) {
      tkCtx.fillStyle = 'rgba(88,52,28,0.34)';
      tkCtx.fillRect(x, y, 2, courseH);
      tkbCtx.fillStyle = '#a4a4a4';
      tkbCtx.fillRect(x, y, 2, courseH);
    }
  }

  // Intense vertical rainwater rust drip bands (signature look from Photo 6!)
  for (let i = 0; i < 340; i++) {
    const x = randT() * 1024;
    const w = 1.5 + randT() * 16;
    const startY = randT() < 0.72 ? 0 : randT() * 190;
    const endY = startY + 120 + randT() * 380;
    const grad = tkCtx.createLinearGradient(0, startY, 0, endY);
    const heavy = randT() > 0.52;
    grad.addColorStop(0, heavy ? 'rgba(72,34,16,0.82)' : 'rgba(136,72,32,0.56)');
    grad.addColorStop(0.45, heavy ? 'rgba(108,52,22,0.58)' : 'rgba(148,84,38,0.36)');
    grad.addColorStop(1, 'rgba(120,64,28,0.04)');
    tkCtx.fillStyle = grad;
    tkCtx.fillRect(x, startY, w, Math.min(484 - startY, endY - startY));
    if (heavy) {
      tkrCtx.fillStyle = '#efefef';
      tkrCtx.globalAlpha = 0.55;
      tkrCtx.fillRect(x, startY, w, Math.min(484 - startY, endY - startY));
      tkrCtx.globalAlpha = 1;
    }
  }

  // Extra dark wide vertical streaks directly matching the photo rhythm
  const darkColumns = [85, 195, 290, 392, 468, 540, 625, 718, 800, 895, 965];
  darkColumns.forEach((cx) => {
    const g = tkCtx.createLinearGradient(cx - 18, 0, cx + 18, 0);
    g.addColorStop(0, 'rgba(68,32,14,0)');
    g.addColorStop(0.5, 'rgba(68,32,14,0.48)');
    g.addColorStop(1, 'rgba(68,32,14,0)');
    tkCtx.fillStyle = g;
    tkCtx.fillRect(cx - 18, 0, 36, 480);
  });

  // Blue bottom painted band (exact match to photo IMG_20261223_103652_015)
  const blueTop = 480;
  tkCtx.fillStyle = '#2561a8';
  tkCtx.fillRect(0, blueTop, 1024, 32);
  // Subtle cream/rust grime over blue band
  for (let i = 0; i < 120; i++) {
    const x = randT() * 1024;
    tkCtx.fillStyle = randT() > 0.5 ? 'rgba(55,42,30,0.4)' : 'rgba(218,225,235,0.28)';
    tkCtx.fillRect(x, blueTop + randT() * 22, 4 + randT() * 16, 6 + randT() * 16);
  }

  // Stencil "T-23-01" matching right-front side of tank shell in field photo
  tkCtx.save();
  tkCtx.font = 'bold 30px Arial, sans-serif';
  tkCtx.fillStyle = 'rgba(28,22,18,0.88)';
  tkCtx.textAlign = 'center';
  tkCtx.fillText('T-23-01', 350, 172);
  tkCtx.fillText('T-23-01', 862, 172);
  tkCtx.restore();

  // 8. Distant white storage sphere domes with rust caps & meridian welds
  const [spC, spCtx] = makeCanvas(512, 512);
  const randS = mulberry32(808);
  spCtx.fillStyle = '#ece9e2';
  spCtx.fillRect(0, 0, 512, 512);
  const sg = spCtx.createLinearGradient(0, 0, 0, 320);
  sg.addColorStop(0, '#8d4c26');
  sg.addColorStop(0.55, 'rgba(165,98,48,0.58)');
  sg.addColorStop(1, 'rgba(235,232,224,0)');
  spCtx.fillStyle = sg;
  spCtx.fillRect(0, 0, 512, 320);
  for (let i = 0; i < 130; i++) {
    const x = randS() * 512;
    spCtx.fillStyle = 'rgba(110,56,24,0.38)';
    spCtx.fillRect(x, 0, 2 + randS() * 8, 90 + randS() * 270);
  }
  spCtx.strokeStyle = 'rgba(70,58,48,0.32)';
  spCtx.lineWidth = 2;
  for (let i = 0; i < 12; i++) {
    spCtx.beginPath();
    spCtx.moveTo((i / 12) * 512, 0);
    spCtx.lineTo((i / 12) * 512, 512);
    spCtx.stroke();
  }
  for (let y = 128; y < 512; y += 128) {
    spCtx.beginPath();
    spCtx.moveTo(0, y);
    spCtx.lineTo(512, y);
    spCtx.stroke();
  }

  // 9. Pressure Gauge (PI) Dial Face
  const [gdC, gdCtx] = makeCanvas(256, 256);
  gdCtx.fillStyle = '#ebe6d9';
  gdCtx.beginPath();
  gdCtx.arc(128, 128, 124, 0, Math.PI * 2);
  gdCtx.fill();
  gdCtx.strokeStyle = '#333';
  gdCtx.lineWidth = 6;
  gdCtx.stroke();
  gdCtx.strokeStyle = '#b91c1c';
  gdCtx.lineWidth = 10;
  gdCtx.beginPath();
  gdCtx.arc(128, 128, 96, -0.35, 0.72);
  gdCtx.stroke();
  for (let i = 0; i <= 20; i++) {
    const ang = Math.PI * 0.75 + (i / 20) * (Math.PI * 1.5);
    const rOuter = 106;
    const rInner = i % 2 === 0 ? 84 : 94;
    gdCtx.strokeStyle = '#1f2937';
    gdCtx.lineWidth = i % 2 === 0 ? 4 : 2;
    gdCtx.beginPath();
    gdCtx.moveTo(128 + Math.cos(ang) * rInner, 128 + Math.sin(ang) * rInner);
    gdCtx.lineTo(128 + Math.cos(ang) * rOuter, 128 + Math.sin(ang) * rOuter);
    gdCtx.stroke();
  }
  gdCtx.fillStyle = '#111827';
  gdCtx.font = 'bold 26px Arial';
  gdCtx.textAlign = 'center';
  gdCtx.fillText('PSI', 128, 182);
  gdCtx.font = 'bold 16px Arial';
  gdCtx.fillText('0', 74, 174);
  gdCtx.fillText('100', 128, 62);
  gdCtx.fillText('200', 180, 174);
  gdCtx.strokeStyle = '#111827';
  gdCtx.lineWidth = 6;
  gdCtx.beginPath();
  gdCtx.moveTo(128, 128);
  gdCtx.lineTo(80, 96);
  gdCtx.stroke();
  gdCtx.fillStyle = '#374151';
  gdCtx.beginPath();
  gdCtx.arc(128, 128, 11, 0, Math.PI * 2);
  gdCtx.fill();

  // 10. Embossed "ANACO" cast nameplate for swing check valves
  const [anC, anCtx] = makeCanvas(256, 96);
  anCtx.fillStyle = '#a3624d';
  anCtx.fillRect(0, 0, 256, 96);
  anCtx.font = 'bold 54px Arial Black, Arial, sans-serif';
  anCtx.textAlign = 'center';
  anCtx.textBaseline = 'middle';
  anCtx.fillStyle = '#4a2318';
  anCtx.fillText('ANACO', 131, 52);
  anCtx.fillStyle = '#d48d72';
  anCtx.fillText('ANACO', 127, 46);

  // 11. Raised "HECHO EN VENEZUELA" plate for main gate valve V-01
  const [vzC, vzCtx] = makeCanvas(320, 96);
  vzCtx.fillStyle = '#e5dfcb';
  vzCtx.fillRect(0, 0, 320, 96);
  vzCtx.font = 'bold 28px Arial, sans-serif';
  vzCtx.textAlign = 'center';
  vzCtx.textBaseline = 'middle';
  vzCtx.fillStyle = '#8b8168';
  vzCtx.fillText('HECHO EN', 161, 33);
  vzCtx.fillText('VENEZUELA', 161, 66);
  vzCtx.fillStyle = '#f4f0e2';
  vzCtx.fillText('HECHO EN', 159, 31);
  vzCtx.fillText('VENEZUELA', 159, 64);

  // 12. Dark stenciled "V-86" marking on left reducer
  const [v86C, v86Ctx] = makeCanvas(256, 96);
  v86Ctx.fillStyle = '#a8644f';
  v86Ctx.fillRect(0, 0, 256, 96);
  v86Ctx.font = 'bold 58px Arial Black, Arial, sans-serif';
  v86Ctx.textAlign = 'center';
  v86Ctx.textBaseline = 'middle';
  v86Ctx.fillStyle = 'rgba(30,18,14,0.82)';
  v86Ctx.fillText('V-86', 128, 50);

  // 13. Square weathered metal ID tag plate with folded rim
  const [tpC, tpCtx] = makeCanvas(256, 256);
  const randTp = mulberry32(909);
  tpCtx.fillStyle = '#5e4f42';
  tpCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 520; i++) {
    tpCtx.fillStyle = randTp() > 0.5 ? '#786252' : '#40342a';
    tpCtx.globalAlpha = 0.48;
    tpCtx.fillRect(randTp() * 256, randTp() * 256, 8, 8);
  }
  tpCtx.globalAlpha = 1;
  tpCtx.strokeStyle = '#332920';
  tpCtx.lineWidth = 14;
  tpCtx.strokeRect(7, 7, 242, 242);
  tpCtx.strokeStyle = '#8b7766';
  tpCtx.lineWidth = 3;
  tpCtx.strokeRect(16, 16, 224, 224);

  // 14. Yellow/dirty caution tape wrap around valve V-03
  const [ytC, ytCtx] = makeCanvas(128, 128);
  ytCtx.fillStyle = '#dfbe2c';
  ytCtx.fillRect(0, 0, 128, 128);
  ytCtx.fillStyle = '#292524';
  for (let i = -128; i < 256; i += 28) {
    ytCtx.beginPath();
    ytCtx.moveTo(i, 0);
    ytCtx.lineTo(i + 12, 0);
    ytCtx.lineTo(i + 140, 128);
    ytCtx.lineTo(i + 128, 128);
    ytCtx.closePath();
    ytCtx.fill();
  }
  // Grime patches
  ytCtx.fillStyle = 'rgba(72,56,34,0.32)';
  ytCtx.fillRect(0, 82, 128, 46);

  // 15. Galvanized steel C-channel & U-bolt texture (crystalline zinc spangle)
  const [gvC, gvCtx] = makeCanvas(256, 256);
  const randGv = mulberry32(1111);
  gvCtx.fillStyle = '#b9bfc4';
  gvCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 460; i++) {
    const shade = 152 + Math.floor(randGv() * 62);
    gvCtx.fillStyle = `rgb(${shade},${shade + 3},${shade + 6})`;
    gvCtx.globalAlpha = 0.35;
    gvCtx.fillRect(randGv() * 256, randGv() * 256, 10 + randGv() * 22, 10 + randGv() * 22);
  }
  gvCtx.globalAlpha = 1;

  // 16. Photorealistic tropical sky dome with horizon haze & sunlit clouds (Guatire / El Ávila)
  const [skC, skCtx] = makeCanvas(1024, 512);
  const randSk = mulberry32(1212);
  const skyGrad = skCtx.createLinearGradient(0, 0, 0, 512);
  skyGrad.addColorStop(0.0, '#3e73b3');
  skyGrad.addColorStop(0.28, '#6698cf');
  skyGrad.addColorStop(0.46, '#a9c7e4');
  skyGrad.addColorStop(0.54, '#dce6ef');
  skyGrad.addColorStop(0.62, '#c8d6df');
  skyGrad.addColorStop(1.0, '#7c8d7a');
  skCtx.fillStyle = skyGrad;
  skCtx.fillRect(0, 0, 1024, 512);

  // Soft sunlit cumulus clouds along upper-horizon band
  for (let c = 0; c < 42; c++) {
    const cx = randSk() * 1024;
    const cy = 120 + randSk() * 115;
    const puffs = 5 + Math.floor(randSk() * 6);
    for (let p = 0; p < puffs; p++) {
      const px = cx + (randSk() - 0.5) * 90;
      const py = cy + (randSk() - 0.5) * 24;
      const rx = 24 + randSk() * 44;
      const ry = 10 + randSk() * 20;
      const cg = skCtx.createRadialGradient(px, py - ry * 0.25, 2, px, py, rx);
      cg.addColorStop(0, 'rgba(255,255,255,0.68)');
      cg.addColorStop(0.6, 'rgba(240,245,252,0.34)');
      cg.addColorStop(1, 'rgba(225,235,246,0)');
      skCtx.fillStyle = cg;
      skCtx.beginPath();
      skCtx.ellipse(px, py, rx, ry, 0, 0, Math.PI * 2);
      skCtx.fill();
    }
  }

  // 17. Soft radial contact shadow decal for pedestals & tank grounding
  const [csC, csCtx] = makeCanvas(256, 256);
  const csg = csCtx.createRadialGradient(128, 128, 18, 128, 128, 124);
  csg.addColorStop(0, 'rgba(20,18,14,0.62)');
  csg.addColorStop(0.62, 'rgba(20,18,14,0.28)');
  csg.addColorStop(1, 'rgba(20,18,14,0)');
  csCtx.fillStyle = csg;
  csCtx.fillRect(0, 0, 256, 256);

  return {
    pipeRustColor: track(finalizeTexture(pipeC, true, maxAnisotropy, 1, 1)),
    pipeRustBump: track(finalizeTexture(pipeB, false, maxAnisotropy, 1, 1)),
    pipeRustRough: track(finalizeTexture(pipeR, false, maxAnisotropy, 1, 1)),
    valveCreamColor: track(finalizeTexture(vcC, true, maxAnisotropy, 1, 1)),
    valveCreamBump: track(finalizeTexture(vcB, false, maxAnisotropy, 1, 1)),
    concreteColor: track(finalizeTexture(conC, true, maxAnisotropy, 3, 1.5)),
    concreteBump: track(finalizeTexture(conB, false, maxAnisotropy, 3, 1.5)),
    concreteRough: track(finalizeTexture(conR, false, maxAnisotropy, 3, 1.5)),
    dikeFloorColor: track(finalizeTexture(flC, true, maxAnisotropy, 7, 7)),
    dikeFloorBump: track(finalizeTexture(flB, false, maxAnisotropy, 7, 7)),
    grassBermsColor: track(finalizeTexture(grC, true, maxAnisotropy, 5, 2)),
    asphaltColor: track(finalizeTexture(asC, true, maxAnisotropy, 5, 2)),
    asphaltBump: track(finalizeTexture(asB, false, maxAnisotropy, 5, 2)),
    tankShellColor: track(finalizeTexture(tkC, true, maxAnisotropy, 1, 1)),
    tankShellBump: track(finalizeTexture(tkB, false, maxAnisotropy, 1, 1)),
    tankShellRough: track(finalizeTexture(tkR, false, maxAnisotropy, 1, 1)),
    sphereShellColor: track(finalizeTexture(spC, true, maxAnisotropy, 1, 1)),
    gaugeDialColor: track(finalizeTexture(gdC, true, maxAnisotropy, 1, 1)),
    anacoPlateColor: track(finalizeTexture(anC, true, maxAnisotropy, 1, 1)),
    madeInVzlaColor: track(finalizeTexture(vzC, true, maxAnisotropy, 1, 1)),
    v86StencilColor: track(finalizeTexture(v86C, true, maxAnisotropy, 1, 1)),
    tagPlateColor: track(finalizeTexture(tpC, true, maxAnisotropy, 1, 1)),
    yellowTapeColor: track(finalizeTexture(ytC, true, maxAnisotropy, 2, 1)),
    galvSteelColor: track(finalizeTexture(gvC, true, maxAnisotropy, 1, 2)),
    skyDomeColor: track(
      finalizeTexture(skC, true, maxAnisotropy, 1, 1, THREE.ClampToEdgeWrapping)
    ),
    contactShadowAlpha: track(
      finalizeTexture(csC, false, maxAnisotropy, 1, 1, THREE.ClampToEdgeWrapping)
    ),
    disposeAll: () => {
      all.forEach((t) => t.dispose());
    },
  };
}
