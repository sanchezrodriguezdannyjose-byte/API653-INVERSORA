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

  // 1. Matte sun-bleached oxide-red peeling steel pipe (zero plastic sheen, matches field close-ups)
  const [pipeC, pCtx] = makeCanvas(512, 512);
  const [pipeB, pbCtx] = makeCanvas(512, 512);
  const [pipeR, prCtx] = makeCanvas(512, 512);
  const randP = mulberry32(101);

  pCtx.fillStyle = '#a06a58';
  pCtx.fillRect(0, 0, 512, 512);
  pbCtx.fillStyle = '#808080';
  pbCtx.fillRect(0, 0, 512, 512);
  prCtx.fillStyle = '#eaeaea';
  prCtx.fillRect(0, 0, 512, 512);

  // Subtle dusty sun-bleached terracotta mottling (low saturation)
  for (let i = 0; i < 950; i++) {
    const x = randP() * 512;
    const y = randP() * 512;
    const r = 5 + randP() * 24;
    const palette = ['#aa7461', '#8d5948', '#9c6756', '#76493b', '#b37e6a', '#855343', '#966b5c'];
    pCtx.fillStyle = palette[Math.floor(randP() * palette.length)];
    pCtx.globalAlpha = 0.16 + randP() * 0.2;
    pCtx.beginPath();
    pCtx.ellipse(x, y, r, r * (0.35 + randP() * 0.75), randP() * Math.PI, 0, Math.PI * 2);
    pCtx.fill();
  }

  // Helper to draw jagged peeling paint flake polygon
  const drawFlake = (
    ctx: CanvasRenderingContext2D,
    cx: number,
    cy: number,
    rx: number,
    ry: number,
    rot: number,
    verts: number[]
  ) => {
    ctx.beginPath();
    const count = verts.length;
    for (let v = 0; v < count; v++) {
      const ang = (v / count) * Math.PI * 2 + rot;
      const rad = verts[v];
      const vx = cx + Math.cos(ang) * rx * rad;
      const vy = cy + Math.sin(ang) * ry * rad;
      if (v === 0) ctx.moveTo(vx, vy);
      else ctx.lineTo(vx, vy);
    }
    ctx.closePath();
    ctx.fill();
  };

  // Sharp peeling paint chips, dark undercut crevices & exposed rust scale
  for (let i = 0; i < 520; i++) {
    const x = randP() * 512;
    const y = randP() * 512;
    const rw = 2.5 + randP() * 14;
    const rh = 2.0 + randP() * 10;
    const rot = randP() * Math.PI;
    const nVerts = 5 + Math.floor(randP() * 4);
    const verts: number[] = [];
    for (let v = 0; v < nVerts; v++) verts.push(0.55 + randP() * 0.72);
    const kind = randP();
    if (kind > 0.64) {
      // Dark undercut crevice shadow behind lifted flake
      pCtx.globalAlpha = 0.62;
      pCtx.fillStyle = '#331c15';
      drawFlake(pCtx, x + 1.4, y + 1.6, rw * 1.04, rh * 1.04, rot, verts);

      // Matte peeling red-oxide/dusty crimson chip
      pCtx.globalAlpha = 0.9;
      pCtx.fillStyle = randP() > 0.45 ? '#a44435' : '#bd7b62';
      drawFlake(pCtx, x, y, rw * 0.92, rh * 0.92, rot, verts);

      pbCtx.fillStyle = '#f2f2f2';
      drawFlake(pbCtx, x, y, rw * 0.92, rh * 0.92, rot, verts);

      prCtx.fillStyle = '#dcdcdc';
      drawFlake(prCtx, x, y, rw * 0.92, rh * 0.92, rot, verts);
    } else if (kind > 0.22) {
      // Deep pitted rust scar
      pCtx.globalAlpha = 0.68;
      pCtx.fillStyle = randP() > 0.4 ? '#522c21' : '#6c3825';
      drawFlake(pCtx, x, y, rw, rh, rot, verts);

      pbCtx.fillStyle = '#242424';
      drawFlake(pbCtx, x, y, rw, rh, rot, verts);

      prCtx.fillStyle = '#fcfcfc';
      drawFlake(prCtx, x, y, rw, rh, rot, verts);
    } else {
      // Subtle chalky primer / grey-olive weathering speckles
      pCtx.globalAlpha = 0.48;
      pCtx.fillStyle = randP() > 0.45 ? '#c4beaa' : '#8b917d';
      drawFlake(pCtx, x, y, rw * 0.52, rh * 0.45, rot, verts);
      pbCtx.fillStyle = '#bcbcbc';
      drawFlake(pbCtx, x, y, rw * 0.52, rh * 0.45, rot, verts);
    }
  }

  // Fine matte rust micro-grain
  pCtx.globalAlpha = 0.38;
  for (let i = 0; i < 1600; i++) {
    const x = randP() * 512;
    const y = randP() * 512;
    const s = 1 + randP() * 2.2;
    pCtx.fillStyle = randP() > 0.5 ? '#3d2219' : '#c69e8a';
    pCtx.fillRect(x, y, s, s);
    pbCtx.fillStyle = randP() > 0.5 ? '#484848' : '#c4c4c4';
    pbCtx.fillRect(x, y, s, s);
  }
  pCtx.globalAlpha = 1;

  // 2. Weathered chalky cream gate valve paint with grease & rust chips
  const [vcC, vcCtx] = makeCanvas(256, 256);
  const [vcB, vcbCtx] = makeCanvas(256, 256);
  const randV = mulberry32(202);
  vcCtx.fillStyle = '#ded7c3';
  vcCtx.fillRect(0, 0, 256, 256);
  vcbCtx.fillStyle = '#929292';
  vcbCtx.fillRect(0, 0, 256, 256);

  for (let i = 0; i < 420; i++) {
    const x = randV() * 256;
    const y = randV() * 256;
    const r = 1.5 + randV() * 9.5;
    const roll = randV();
    if (roll > 0.84) {
      vcCtx.fillStyle = '#6f3e28';
      vcCtx.globalAlpha = 0.65;
      vcCtx.beginPath();
      vcCtx.ellipse(x, y, r, r * 0.62, randV() * Math.PI, 0, Math.PI * 2);
      vcCtx.fill();
      vcbCtx.fillStyle = '#363636';
      vcbCtx.beginPath();
      vcbCtx.ellipse(x, y, r * 0.8, r * 0.52, 0, 0, Math.PI * 2);
      vcbCtx.fill();
    } else if (roll > 0.65) {
      vcCtx.fillStyle = '#b7a982';
      vcCtx.globalAlpha = 0.3;
      vcCtx.beginPath();
      vcCtx.ellipse(x, y, r * 0.72, r * 1.5, 0, 0, Math.PI * 2);
      vcCtx.fill();
    } else {
      vcCtx.fillStyle = roll > 0.35 ? '#cdc4ac' : '#eae4d2';
      vcCtx.globalAlpha = 0.28;
      vcCtx.beginPath();
      vcCtx.arc(x, y, r, 0, Math.PI * 2);
      vcCtx.fill();
    }
  }
  vcCtx.globalAlpha = 1;

  // 3. Weathered concrete sloped dike wall (panel joints + dark vertical rain runoff + mossy lower toe)
  const [conC, conCtx] = makeCanvas(512, 512);
  const [conB, conbCtx] = makeCanvas(512, 512);
  const [conR, conrCtx] = makeCanvas(512, 512);
  const randC = mulberry32(303);
  conCtx.fillStyle = '#73716a';
  conCtx.fillRect(0, 0, 512, 512);
  conbCtx.fillStyle = '#808080';
  conbCtx.fillRect(0, 0, 512, 512);
  conrCtx.fillStyle = '#ececec';
  conrCtx.fillRect(0, 0, 512, 512);

  // Subtle horizontal lift seams & vertical expansion joints
  conCtx.strokeStyle = 'rgba(38,37,34,0.48)';
  conCtx.lineWidth = 3;
  conbCtx.strokeStyle = '#323232';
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
  conCtx.strokeStyle = 'rgba(46,45,40,0.22)';
  conCtx.lineWidth = 2;
  conCtx.beginPath();
  conCtx.moveTo(0, 256);
  conCtx.lineTo(512, 256);
  conCtx.stroke();

  // Aggregate mottling & weathered cement patches
  for (let i = 0; i < 1800; i++) {
    const x = randC() * 512;
    const y = randC() * 512;
    const w = 2 + randC() * 16;
    const h = 3 + randC() * 32;
    const bright = randC() > 0.52;
    conCtx.fillStyle = bright ? '#98958c' : '#4f4e48';
    conCtx.globalAlpha = 0.14 + randC() * 0.14;
    conCtx.fillRect(x, y, w, h);
    conbCtx.fillStyle = bright ? '#a8a8a8' : '#585858';
    conbCtx.fillRect(x, y, w, h);
  }

  // Heavy tropical rainwater dark streaks running down concrete slope (key visual cue in photos!)
  for (let i = 0; i < 155; i++) {
    const x = randC() * 512;
    const g = conCtx.createLinearGradient(x, 0, x, 512);
    g.addColorStop(0, 'rgba(36,37,32,0.48)');
    g.addColorStop(0.5, 'rgba(48,47,41,0.22)');
    g.addColorStop(0.88, 'rgba(38,44,30,0.42)');
    g.addColorStop(1, 'rgba(32,40,24,0.52)');
    conCtx.fillStyle = g;
    conCtx.globalAlpha = 0.58;
    conCtx.fillRect(x, 0, 2 + randC() * 10, 512);
  }

  // Mossy damp darkening band near bottom inner toe (meets grass)
  const toeGrad = conCtx.createLinearGradient(0, 420, 0, 512);
  toeGrad.addColorStop(0, 'rgba(38,46,28,0)');
  toeGrad.addColorStop(1, 'rgba(34,44,24,0.52)');
  conCtx.fillStyle = toeGrad;
  conCtx.globalAlpha = 1;
  conCtx.fillRect(0, 420, 512, 92);

  // Subtle pale bleached top edge (sun-exposed concrete crest)
  const topGrad = conCtx.createLinearGradient(0, 0, 0, 46);
  topGrad.addColorStop(0, 'rgba(176,172,160,0.38)');
  topGrad.addColorStop(1, 'rgba(176,172,160,0)');
  conCtx.fillStyle = topGrad;
  conCtx.fillRect(0, 0, 512, 46);

  // Crisp aggregate grit
  for (let i = 0; i < 2400; i++) {
    const x = randC() * 512;
    const y = randC() * 512;
    conCtx.fillStyle = randC() > 0.5 ? '#c6c2b6' : '#3a3934';
    conCtx.globalAlpha = 0.28;
    conCtx.fillRect(x, y, 2, 2);
  }
  conCtx.globalAlpha = 1;

  // 4. Fine-grained compacted tan sand + crisp organic patchy weeds (zero blurry circles!)
  const [flC, flCtx] = makeCanvas(512, 512);
  const [flB, flbCtx] = makeCanvas(512, 512);
  const randF = mulberry32(404);
  flCtx.fillStyle = '#c8bca6';
  flCtx.fillRect(0, 0, 512, 512);
  flbCtx.fillStyle = '#7e7e7e';
  flbCtx.fillRect(0, 0, 512, 512);

  // Fine compacted sand grain patches
  for (let i = 0; i < 2400; i++) {
    const x = randF() * 512;
    const y = randF() * 512;
    const rw = 2 + randF() * 8;
    const rh = 1.5 + randF() * 6;
    flCtx.fillStyle = randF() > 0.5 ? '#d6cbb7' : '#ae9f87';
    flCtx.globalAlpha = 0.22;
    flCtx.fillRect(x, y, rw, rh);
    flbCtx.fillStyle = randF() > 0.5 ? '#969696' : '#6c6c6c';
    flbCtx.fillRect(x, y, rw, rh);
  }

  // Organic scattered grass/moss speckles grouped in loose natural clusters
  for (let c = 0; c < 34; c++) {
    const cx = randF() * 512;
    const cy = randF() * 512;
    const spread = 12 + randF() * 34;
    const dots = 22 + Math.floor(randF() * 38);
    for (let d = 0; d < dots; d++) {
      const ang = randF() * Math.PI * 2;
      const dist = randF() * spread;
      const px = cx + Math.cos(ang) * dist;
      const py = cy + Math.sin(ang) * dist;
      const sz = 1.5 + randF() * 4.5;
      flCtx.fillStyle = randF() > 0.45 ? '#5c6f3e' : '#73824b';
      flCtx.globalAlpha = 0.42 + randF() * 0.34;
      flCtx.fillRect(px, py, sz * (0.8 + randF() * 0.8), sz * 0.7);
      flbCtx.fillStyle = '#aeaeae';
      flbCtx.fillRect(px, py, sz, sz);
    }
  }

  // Tiny pebbles & sand grit
  flCtx.globalAlpha = 0.55;
  for (let i = 0; i < 1200; i++) {
    const x = randF() * 512;
    const y = randF() * 512;
    flCtx.fillStyle = randF() > 0.5 ? '#8e8271' : '#e6decc';
    flCtx.fillRect(x, y, 1.5 + randF() * 2, 1.5 + randF() * 1.5);
  }
  flCtx.globalAlpha = 1;

  // 5. Lush crisp tropical grass strip along dike crest & outer edges
  const [grC, grCtx] = makeCanvas(512, 512);
  const randG = mulberry32(505);
  grCtx.fillStyle = '#4e6931';
  grCtx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 320; i++) {
    const x = randG() * 512;
    const y = randG() * 512;
    grCtx.fillStyle = randG() > 0.5 ? 'rgba(132,120,86,0.28)' : 'rgba(56,82,34,0.38)';
    grCtx.fillRect(x, y, 8 + randG() * 20, 8 + randG() * 20);
  }
  for (let i = 0; i < 5200; i++) {
    const x = randG() * 512;
    const y = randG() * 512;
    grCtx.strokeStyle =
      randG() > 0.62 ? '#719242' : randG() > 0.3 ? '#36501f' : '#8a9d56';
    grCtx.lineWidth = 1 + randG() * 1.4;
    grCtx.globalAlpha = 0.78;
    grCtx.beginPath();
    grCtx.moveTo(x, y);
    grCtx.lineTo(x + (randG() - 0.5) * 6, y - 4 - randG() * 9);
    grCtx.stroke();
  }
  grCtx.globalAlpha = 1;

  // 6. Sun-bleached weathered asphalt walkway along berm exterior
  const [asC, asCtx] = makeCanvas(256, 256);
  const [asB, asbCtx] = makeCanvas(256, 256);
  const randA = mulberry32(606);
  asCtx.fillStyle = '#929089';
  asCtx.fillRect(0, 0, 256, 256);
  asbCtx.fillStyle = '#808080';
  asbCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 5000; i++) {
    const x = randA() * 256;
    const y = randA() * 256;
    const v = 96 + Math.floor(randA() * 94);
    asCtx.fillStyle = `rgb(${v},${v - 1},${v - 5})`;
    asCtx.fillRect(x, y, 1.3 + randA() * 1.4, 1.3 + randA() * 1.4);
    const bv = 56 + Math.floor(randA() * 140);
    asbCtx.fillStyle = `rgb(${bv},${bv},${bv})`;
    asbCtx.fillRect(x, y, 2, 2);
  }

  // 7. Tank T23-01 shell (authentic vertical rust streaks + staggered weld courses + blue bottom band + T23-01 stencil)
  const [tkC, tkCtx] = makeCanvas(1024, 512);
  const [tkB, tkbCtx] = makeCanvas(1024, 512);
  const [tkR, tkrCtx] = makeCanvas(1024, 512);
  const randT = mulberry32(707);
  tkCtx.fillStyle = '#e0d6c2';
  tkCtx.fillRect(0, 0, 1024, 512);
  tkbCtx.fillStyle = '#808080';
  tkbCtx.fillRect(0, 0, 1024, 512);
  tkrCtx.fillStyle = '#cbcbcb';
  tkrCtx.fillRect(0, 0, 1024, 512);

  // Horizontal & staggered vertical API 650 plate weld courses
  const courses = 8;
  for (let c = 0; c < courses; c++) {
    const y = (c / courses) * 512;
    const courseH = 512 / courses;
    if (c > 0) {
      tkCtx.fillStyle = 'rgba(78,44,24,0.58)';
      tkCtx.fillRect(0, y - 1.5, 1024, 3);
      tkbCtx.fillStyle = '#bdbdbd';
      tkbCtx.fillRect(0, y - 1.5, 1024, 3);
    }
    const offset = c % 2 === 0 ? 0 : 64;
    for (let x = offset; x < 1024; x += 128) {
      tkCtx.fillStyle = 'rgba(84,48,26,0.36)';
      tkCtx.fillRect(x, y, 2, courseH);
      tkbCtx.fillStyle = '#a8a8a8';
      tkbCtx.fillRect(x, y, 2, courseH);
    }
  }

  // Intense vertical rainwater rust drip bands (exact signature look from field photos!)
  for (let i = 0; i < 420; i++) {
    const x = randT() * 1024;
    const w = 1.5 + randT() * 15;
    const startY = randT() < 0.74 ? 0 : randT() * 190;
    const endY = startY + 130 + randT() * 380;
    const grad = tkCtx.createLinearGradient(0, startY, 0, endY);
    const heavy = randT() > 0.5;
    grad.addColorStop(0, heavy ? 'rgba(68,31,15,0.85)' : 'rgba(130,68,30,0.58)');
    grad.addColorStop(0.46, heavy ? 'rgba(104,48,20,0.62)' : 'rgba(142,80,36,0.38)');
    grad.addColorStop(1, 'rgba(116,60,26,0.06)');
    tkCtx.fillStyle = grad;
    tkCtx.fillRect(x, startY, w, Math.min(480 - startY, endY - startY));
    if (heavy) {
      tkrCtx.fillStyle = '#f2f2f2';
      tkrCtx.globalAlpha = 0.58;
      tkrCtx.fillRect(x, startY, w, Math.min(480 - startY, endY - startY));
      tkrCtx.globalAlpha = 1;
    }
  }

  // Deep wide vertical rust columns matching real tank photo
  const darkColumns = [75, 182, 278, 386, 462, 540, 622, 714, 796, 890, 962];
  darkColumns.forEach((cx) => {
    const g = tkCtx.createLinearGradient(cx - 20, 0, cx + 20, 0);
    g.addColorStop(0, 'rgba(64,28,12,0)');
    g.addColorStop(0.5, 'rgba(64,28,12,0.52)');
    g.addColorStop(1, 'rgba(64,28,12,0)');
    tkCtx.fillStyle = g;
    tkCtx.fillRect(cx - 20, 0, 40, 478);
  });

  // Blue bottom painted band with weathered splash grime
  const blueTop = 478;
  tkCtx.fillStyle = '#245ea2';
  tkCtx.fillRect(0, blueTop, 1024, 34);
  for (let i = 0; i < 140; i++) {
    const x = randT() * 1024;
    tkCtx.fillStyle = randT() > 0.5 ? 'rgba(52,38,26,0.42)' : 'rgba(215,222,232,0.26)';
    tkCtx.fillRect(x, blueTop + randT() * 24, 4 + randT() * 16, 6 + randT() * 16);
  }

  // Crisp dark weathered industrial stencil "T23-01" (visible facing manifold & opposite side)
  const drawTankStencil = (sx: number, sy: number) => {
    tkCtx.save();
    tkCtx.font = 'bold 34px Arial, sans-serif';
    tkCtx.textAlign = 'center';
    tkCtx.textBaseline = 'middle';
    // Subtle sun-faded pale primer backing box for crisp readability over rust drips
    tkCtx.fillStyle = 'rgba(226,216,196,0.58)';
    tkCtx.fillRect(sx - 68, sy - 20, 136, 40);
    tkCtx.strokeStyle = 'rgba(46,34,26,0.28)';
    tkCtx.lineWidth = 2;
    tkCtx.strokeRect(sx - 68, sy - 20, 136, 40);
    tkCtx.fillStyle = 'rgba(24,18,14,0.92)';
    tkCtx.fillText('T23-01', sx, sy + 1);
    tkCtx.restore();
  };
  drawTankStencil(548, 162);
  drawTankStencil(44, 162);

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
  for (let i = 0; i < 150; i++) {
    const x = randS() * 512;
    spCtx.fillStyle = 'rgba(110,56,24,0.4)';
    spCtx.fillRect(x, 0, 2 + randS() * 8, 90 + randS() * 270);
  }
  spCtx.strokeStyle = 'rgba(70,58,48,0.34)';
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
  anCtx.fillStyle = '#9b6452';
  anCtx.fillRect(0, 0, 256, 96);
  anCtx.font = 'bold 54px Arial Black, Arial, sans-serif';
  anCtx.textAlign = 'center';
  anCtx.textBaseline = 'middle';
  anCtx.fillStyle = '#432218';
  anCtx.fillText('ANACO', 131, 52);
  anCtx.fillStyle = '#c98e77';
  anCtx.fillText('ANACO', 127, 46);

  // 11. Raised "HECHO EN VENEZUELA" plate for main gate valve V-01
  const [vzC, vzCtx] = makeCanvas(320, 96);
  vzCtx.fillStyle = '#ded7c3';
  vzCtx.fillRect(0, 0, 320, 96);
  vzCtx.font = 'bold 28px Arial, sans-serif';
  vzCtx.textAlign = 'center';
  vzCtx.textBaseline = 'middle';
  vzCtx.fillStyle = '#857b63';
  vzCtx.fillText('HECHO EN', 161, 33);
  vzCtx.fillText('VENEZUELA', 161, 66);
  vzCtx.fillStyle = '#f0ecdc';
  vzCtx.fillText('HECHO EN', 159, 31);
  vzCtx.fillText('VENEZUELA', 159, 64);

  // 12. Dark stenciled "V-86" marking on left reducer
  const [v86C, v86Ctx] = makeCanvas(256, 96);
  v86Ctx.fillStyle = '#9f6957';
  v86Ctx.fillRect(0, 0, 256, 96);
  v86Ctx.font = 'bold 58px Arial Black, Arial, sans-serif';
  v86Ctx.textAlign = 'center';
  v86Ctx.textBaseline = 'middle';
  v86Ctx.fillStyle = 'rgba(28,16,12,0.85)';
  v86Ctx.fillText('V-86', 128, 50);

  // 13. Square weathered metal ID tag plate with folded rim
  const [tpC, tpCtx] = makeCanvas(256, 256);
  const randTp = mulberry32(909);
  tpCtx.fillStyle = '#5c4e42';
  tpCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 580; i++) {
    tpCtx.fillStyle = randTp() > 0.5 ? '#756050' : '#3d3128';
    tpCtx.globalAlpha = 0.5;
    tpCtx.fillRect(randTp() * 256, randTp() * 256, 7, 7);
  }
  tpCtx.globalAlpha = 1;
  tpCtx.strokeStyle = '#30261e';
  tpCtx.lineWidth = 14;
  tpCtx.strokeRect(7, 7, 242, 242);
  tpCtx.strokeStyle = '#877463';
  tpCtx.lineWidth = 3;
  tpCtx.strokeRect(16, 16, 224, 224);

  // 14. Yellow/dirty caution tape wrap around valve V-03
  const [ytC, ytCtx] = makeCanvas(128, 128);
  ytCtx.fillStyle = '#d8b72a';
  ytCtx.fillRect(0, 0, 128, 128);
  ytCtx.fillStyle = '#262321';
  for (let i = -128; i < 256; i += 28) {
    ytCtx.beginPath();
    ytCtx.moveTo(i, 0);
    ytCtx.lineTo(i + 11, 0);
    ytCtx.lineTo(i + 139, 128);
    ytCtx.lineTo(i + 128, 128);
    ytCtx.closePath();
    ytCtx.fill();
  }
  ytCtx.fillStyle = 'rgba(68,52,32,0.36)';
  ytCtx.fillRect(0, 78, 128, 50);

  // 15. Galvanized steel C-channel & U-bolt texture (crystalline zinc spangle)
  const [gvC, gvCtx] = makeCanvas(256, 256);
  const randGv = mulberry32(1111);
  gvCtx.fillStyle = '#b4bac0';
  gvCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 520; i++) {
    const shade = 146 + Math.floor(randGv() * 64);
    gvCtx.fillStyle = `rgb(${shade},${shade + 3},${shade + 5})`;
    gvCtx.globalAlpha = 0.36;
    gvCtx.fillRect(randGv() * 256, randGv() * 256, 8 + randGv() * 20, 8 + randGv() * 20);
  }
  gvCtx.globalAlpha = 1;

  // 16. Crisp sunlit tropical sky dome with hazy lower horizon (Guatire / El Ávila)
  const [skC, skCtx] = makeCanvas(1024, 512);
  const randSk = mulberry32(1212);
  const skyGrad = skCtx.createLinearGradient(0, 0, 0, 512);
  skyGrad.addColorStop(0.0, '#447ec0');
  skyGrad.addColorStop(0.28, '#73a6da');
  skyGrad.addColorStop(0.46, '#b5d0e8');
  skyGrad.addColorStop(0.54, '#dfe8f0');
  skyGrad.addColorStop(0.62, '#c8d6df');
  skyGrad.addColorStop(1.0, '#859684');
  skCtx.fillStyle = skyGrad;
  skCtx.fillRect(0, 0, 1024, 512);

  // Soft sunlit cumulus clouds along upper-horizon band
  for (let c = 0; c < 36; c++) {
    const cx = randSk() * 1024;
    const cy = 128 + randSk() * 110;
    const puffs = 5 + Math.floor(randSk() * 6);
    for (let p = 0; p < puffs; p++) {
      const px = cx + (randSk() - 0.5) * 90;
      const py = cy + (randSk() - 0.5) * 22;
      const rx = 24 + randSk() * 44;
      const ry = 9 + randSk() * 18;
      const cg = skCtx.createRadialGradient(px, py - ry * 0.25, 2, px, py, rx);
      cg.addColorStop(0, 'rgba(255,255,255,0.64)');
      cg.addColorStop(0.6, 'rgba(240,245,252,0.28)');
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
    concreteColor: track(finalizeTexture(conC, true, maxAnisotropy, 3, 1, THREE.RepeatWrapping)),
    concreteBump: track(finalizeTexture(conB, false, maxAnisotropy, 3, 1, THREE.RepeatWrapping)),
    concreteRough: track(finalizeTexture(conR, false, maxAnisotropy, 3, 1, THREE.RepeatWrapping)),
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
