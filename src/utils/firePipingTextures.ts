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
  repeatY = 1
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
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
  concreteRough: THREE.CanvasTexture;
  dikeFloorColor: THREE.CanvasTexture;
  grassBermsColor: THREE.CanvasTexture;
  asphaltColor: THREE.CanvasTexture;
  tankShellColor: THREE.CanvasTexture;
  tankShellBump: THREE.CanvasTexture;
  sphereShellColor: THREE.CanvasTexture;
  gaugeDialColor: THREE.CanvasTexture;
  anacoPlateColor: THREE.CanvasTexture;
  tagPlateColor: THREE.CanvasTexture;
  yellowTapeColor: THREE.CanvasTexture;
  galvSteelColor: THREE.CanvasTexture;
  disposeAll: () => void;
}

export function createFirePipingTextures(maxAnisotropy: number): ProceduralTexturePack {
  const all: THREE.Texture[] = [];
  const track = (t: THREE.CanvasTexture) => {
    all.push(t);
    return t;
  };

  // 1. Weathered oxide-red peeling steel pipe (matching photos closely)
  const [pipeC, pCtx] = makeCanvas(512, 512);
  const [pipeB, pbCtx] = makeCanvas(512, 512);
  const [pipeR, prCtx] = makeCanvas(512, 512);
  const randP = mulberry32(101);

  pCtx.fillStyle = '#a85f4b';
  pCtx.fillRect(0, 0, 512, 512);
  pbCtx.fillStyle = '#808080';
  pbCtx.fillRect(0, 0, 512, 512);
  prCtx.fillStyle = '#c8c8c8';
  prCtx.fillRect(0, 0, 512, 512);

  // Subtle base mottling
  for (let i = 0; i < 650; i++) {
    const x = randP() * 512;
    const y = randP() * 512;
    const r = 6 + randP() * 26;
    const palette = ['#b36c55', '#8c4e3e', '#9c634f', '#734538', '#be745b', '#965846'];
    pCtx.fillStyle = palette[Math.floor(randP() * palette.length)];
    pCtx.globalAlpha = 0.22 + randP() * 0.28;
    pCtx.beginPath();
    pCtx.ellipse(x, y, r, r * (0.45 + randP() * 0.8), randP() * Math.PI, 0, Math.PI * 2);
    pCtx.fill();
  }

  // Exposed dark rust patches + peeling lighter paint flakes
  pCtx.globalAlpha = 1;
  for (let i = 0; i < 240; i++) {
    const x = randP() * 512;
    const y = randP() * 512;
    const rw = 4 + randP() * 18;
    const rh = 3 + randP() * 14;
    const isFlake = randP() > 0.58;
    if (isFlake) {
      pCtx.fillStyle = randP() > 0.5 ? '#c47862' : '#d89b82';
      pCtx.globalAlpha = 0.72;
      pbCtx.fillStyle = '#c8c8c8';
      prCtx.fillStyle = '#a0a0a0';
    } else {
      pCtx.fillStyle = randP() > 0.45 ? '#5c362c' : '#854028';
      pCtx.globalAlpha = 0.65;
      pbCtx.fillStyle = '#404040';
      prCtx.fillStyle = '#f0f0f0';
    }
    pCtx.beginPath();
    pCtx.ellipse(x, y, rw, rh, randP() * Math.PI, 0, Math.PI * 2);
    pCtx.fill();
    pbCtx.beginPath();
    pbCtx.ellipse(x, y, rw, rh, 0, 0, Math.PI * 2);
    pbCtx.fill();
    prCtx.beginPath();
    prCtx.ellipse(x, y, rw, rh, 0, 0, Math.PI * 2);
    prCtx.fill();
  }

  // Tiny pale lichen / primer specks seen in close-ups
  for (let i = 0; i < 320; i++) {
    const x = randP() * 512;
    const y = randP() * 512;
    pCtx.fillStyle = randP() > 0.4 ? '#cfc8a8' : '#3d221c';
    pCtx.globalAlpha = 0.38;
    pCtx.fillRect(x, y, 2 + randP() * 4, 2 + randP() * 4);
  }
  pCtx.globalAlpha = 1;

  // 2. Weathered cream/off-white gate valve paint
  const [vcC, vcCtx] = makeCanvas(256, 256);
  const [vcB, vcbCtx] = makeCanvas(256, 256);
  const randV = mulberry32(202);
  vcCtx.fillStyle = '#dfd8c3';
  vcCtx.fillRect(0, 0, 256, 256);
  vcbCtx.fillStyle = '#909090';
  vcbCtx.fillRect(0, 0, 256, 256);

  for (let i = 0; i < 280; i++) {
    const x = randV() * 256;
    const y = randV() * 256;
    const r = 2 + randV() * 12;
    const chip = randV() > 0.84;
    vcCtx.fillStyle = chip ? '#7f4d34' : randV() > 0.5 ? '#c7bfa7' : '#ece7d5';
    vcCtx.globalAlpha = chip ? 0.52 : 0.28;
    vcCtx.beginPath();
    vcCtx.arc(x, y, r, 0, Math.PI * 2);
    vcCtx.fill();
    if (chip) {
      vcbCtx.fillStyle = '#505050';
      vcbCtx.beginPath();
      vcbCtx.arc(x, y, r * 0.7, 0, Math.PI * 2);
      vcbCtx.fill();
    }
  }
  vcCtx.globalAlpha = 1;

  // 3. Weathered concrete dike wall & pedestals
  const [conC, conCtx] = makeCanvas(512, 512);
  const [conR, conrCtx] = makeCanvas(512, 512);
  const randC = mulberry32(303);
  conCtx.fillStyle = '#787771';
  conCtx.fillRect(0, 0, 512, 512);
  conrCtx.fillStyle = '#dedede';
  conrCtx.fillRect(0, 0, 512, 512);

  for (let i = 0; i < 900; i++) {
    const x = randC() * 512;
    const y = randC() * 512;
    const w = 2 + randC() * 16;
    const h = 4 + randC() * 34;
    conCtx.fillStyle = randC() > 0.5 ? '#5e5e59' : '#96948c';
    conCtx.globalAlpha = 0.14 + randC() * 0.14;
    conCtx.fillRect(x, y, w, h);
  }
  // Rain streaks down the dike slope
  for (let i = 0; i < 80; i++) {
    const x = randC() * 512;
    const g = conCtx.createLinearGradient(x, 0, x, 512);
    g.addColorStop(0, 'rgba(42,42,38,0.28)');
    g.addColorStop(0.5, 'rgba(55,54,48,0.12)');
    g.addColorStop(1, 'rgba(35,38,32,0.25)');
    conCtx.fillStyle = g;
    conCtx.globalAlpha = 0.45;
    conCtx.fillRect(x, 0, 3 + randC() * 10, 512);
  }
  conCtx.globalAlpha = 1;

  // 4. Sandy soil + patchy green grass dike floor
  const [flC, flCtx] = makeCanvas(512, 512);
  const randF = mulberry32(404);
  flCtx.fillStyle = '#b9ad97';
  flCtx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 1200; i++) {
    const x = randF() * 512;
    const y = randF() * 512;
    const r = 3 + randF() * 18;
    const isGrass = randF() > 0.78;
    flCtx.fillStyle = isGrass
      ? randF() > 0.5
        ? '#5b7242'
        : '#73854f'
      : randF() > 0.5
        ? '#cbbda6'
        : '#9c8f79';
    flCtx.globalAlpha = isGrass ? 0.55 : 0.28;
    flCtx.beginPath();
    flCtx.ellipse(x, y, r, r * 0.65, randF() * Math.PI, 0, Math.PI * 2);
    flCtx.fill();
  }
  flCtx.globalAlpha = 1;

  // 5. Lush grass strip along dike crest
  const [grC, grCtx] = makeCanvas(512, 512);
  const randG = mulberry32(505);
  grCtx.fillStyle = '#547335';
  grCtx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 2400; i++) {
    const x = randG() * 512;
    const y = randG() * 512;
    grCtx.strokeStyle =
      randG() > 0.6 ? '#6f8f45' : randG() > 0.3 ? '#3e5a24' : '#859c56';
    grCtx.lineWidth = 1 + randG() * 1.8;
    grCtx.globalAlpha = 0.6;
    grCtx.beginPath();
    grCtx.moveTo(x, y);
    grCtx.lineTo(x + (randG() - 0.5) * 6, y - 4 - randG() * 8);
    grCtx.stroke();
  }
  grCtx.globalAlpha = 1;

  // 6. Asphalt walkway along berm exterior
  const [asC, asCtx] = makeCanvas(256, 256);
  const randA = mulberry32(606);
  asCtx.fillStyle = '#92918b';
  asCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 2800; i++) {
    const x = randA() * 256;
    const y = randA() * 256;
    const v = 105 + Math.floor(randA() * 80);
    asCtx.fillStyle = `rgb(${v},${v},${v - 4})`;
    asCtx.fillRect(x, y, 2, 2);
  }

  // 7. Tank T-23-01 shell (weathered cream/white + heavy vertical rust streaks + blue bottom band + stencil)
  const [tkC, tkCtx] = makeCanvas(1024, 512);
  const [tkB, tkbCtx] = makeCanvas(1024, 512);
  const randT = mulberry32(707);
  tkCtx.fillStyle = '#dfd9ca';
  tkCtx.fillRect(0, 0, 1024, 512);
  tkbCtx.fillStyle = '#808080';
  tkbCtx.fillRect(0, 0, 1024, 512);

  // Horizontal weld course rings
  const courses = 8;
  for (let c = 1; c < courses; c++) {
    const y = (c / courses) * 512;
    tkCtx.fillStyle = 'rgba(95,62,40,0.42)';
    tkCtx.fillRect(0, y - 1, 1024, 2);
    tkbCtx.fillStyle = '#a6a6a6';
    tkbCtx.fillRect(0, y - 1, 1024, 2);
  }

  // Vertical rust streaks running top → bottom (signature look in photos!)
  for (let i = 0; i < 260; i++) {
    const x = randT() * 1024;
    const w = 2 + randT() * 14;
    const startY = randT() < 0.65 ? 0 : randT() * 180;
    const endY = startY + 120 + randT() * 380;
    const grad = tkCtx.createLinearGradient(0, startY, 0, endY);
    const dark = randT() > 0.45 ? 'rgba(92,48,24,0.68)' : 'rgba(138,74,34,0.52)';
    grad.addColorStop(0, dark);
    grad.addColorStop(0.6, 'rgba(128,68,30,0.34)');
    grad.addColorStop(1, 'rgba(120,64,28,0.04)');
    tkCtx.fillStyle = grad;
    tkCtx.fillRect(x, startY, w, Math.min(486 - startY, endY - startY));
  }

  // Blue bottom painted band (exact match to photo IMG_20261223_103652_015)
  const blueTop = 482;
  tkCtx.fillStyle = '#2561a8';
  tkCtx.fillRect(0, blueTop, 1024, 30);
  // Subtle grime over blue band
  for (let i = 0; i < 90; i++) {
    const x = randT() * 1024;
    tkCtx.fillStyle = randT() > 0.5 ? 'rgba(40,35,28,0.35)' : 'rgba(210,220,235,0.22)';
    tkCtx.fillRect(x, blueTop + randT() * 20, 4 + randT() * 18, 6 + randT() * 16);
  }

  // Stencil "T-23-01" positioned on the camera-facing side of the tank
  tkCtx.save();
  tkCtx.font = 'bold 28px Arial, sans-serif';
  tkCtx.fillStyle = 'rgba(30,24,20,0.82)';
  tkCtx.textAlign = 'center';
  tkCtx.fillText('T-23-01', 350, 175);
  tkCtx.fillText('T-23-01', 862, 175);
  tkCtx.restore();

  // 8. Distant white storage sphere domes with rust caps
  const [spC, spCtx] = makeCanvas(512, 512);
  const randS = mulberry32(808);
  spCtx.fillStyle = '#ebe8e0';
  spCtx.fillRect(0, 0, 512, 512);
  const sg = spCtx.createLinearGradient(0, 0, 0, 290);
  sg.addColorStop(0, '#96562e');
  sg.addColorStop(0.55, 'rgba(165,98,48,0.52)');
  sg.addColorStop(1, 'rgba(235,232,224,0)');
  spCtx.fillStyle = sg;
  spCtx.fillRect(0, 0, 512, 290);
  for (let i = 0; i < 95; i++) {
    const x = randS() * 512;
    spCtx.fillStyle = 'rgba(120,62,28,0.32)';
    spCtx.fillRect(x, 0, 2 + randS() * 8, 80 + randS() * 260);
  }
  // Meridian seam lines
  spCtx.strokeStyle = 'rgba(70,58,48,0.28)';
  spCtx.lineWidth = 2;
  for (let i = 0; i < 8; i++) {
    spCtx.beginPath();
    spCtx.moveTo((i / 8) * 512, 0);
    spCtx.lineTo((i / 8) * 512, 512);
    spCtx.stroke();
  }

  // 9. Pressure Gauge (PI) Dial Face
  const [gdC, gdCtx] = makeCanvas(256, 256);
  gdCtx.fillStyle = '#e8e4d8';
  gdCtx.beginPath();
  gdCtx.arc(128, 128, 124, 0, Math.PI * 2);
  gdCtx.fill();
  gdCtx.strokeStyle = '#333';
  gdCtx.lineWidth = 6;
  gdCtx.stroke();

  // Warning arc
  gdCtx.strokeStyle = '#b91c1c';
  gdCtx.lineWidth = 10;
  gdCtx.beginPath();
  gdCtx.arc(128, 128, 96, -0.35, 0.72);
  gdCtx.stroke();

  // Ticks 0..200 PSI
  for (let i = 0; i <= 20; i++) {
    const ang = (Math.PI * 0.75) + (i / 20) * (Math.PI * 1.5);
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
  // Needle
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

  // 10. Embossed "ANACO" nameplate for swing check valves
  const [anC, anCtx] = makeCanvas(256, 96);
  anCtx.fillStyle = '#9f5c47';
  anCtx.fillRect(0, 0, 256, 96);
  anCtx.font = 'bold 54px Arial Black, Arial, sans-serif';
  anCtx.textAlign = 'center';
  anCtx.textBaseline = 'middle';
  anCtx.fillStyle = '#4e271b';
  anCtx.fillText('ANACO', 131, 51);
  anCtx.fillStyle = '#cf856b';
  anCtx.fillText('ANACO', 127, 47);

  // 11. Square weathered metal ID tag plate
  const [tpC, tpCtx] = makeCanvas(256, 256);
  const randTp = mulberry32(909);
  tpCtx.fillStyle = '#5c4d41';
  tpCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 400; i++) {
    tpCtx.fillStyle = randTp() > 0.5 ? '#756050' : '#43382e';
    tpCtx.globalAlpha = 0.45;
    tpCtx.fillRect(randTp() * 256, randTp() * 256, 8, 8);
  }
  tpCtx.globalAlpha = 1;
  tpCtx.strokeStyle = '#332920';
  tpCtx.lineWidth = 10;
  tpCtx.strokeRect(8, 8, 240, 240);

  // 12. Yellow caution tape wrap around valve V-03
  const [ytC, ytCtx] = makeCanvas(128, 128);
  ytCtx.fillStyle = '#e6c229';
  ytCtx.fillRect(0, 0, 128, 128);
  ytCtx.fillStyle = '#292524';
  for (let i = -128; i < 256; i += 28) {
    ytCtx.beginPath();
    ytCtx.moveTo(i, 0);
    ytCtx.lineTo(i + 14, 0);
    ytCtx.lineTo(i + 142, 128);
    ytCtx.lineTo(i + 128, 128);
    ytCtx.closePath();
    ytCtx.fill();
  }

  // 13. Galvanized steel C-channel & U-bolt texture
  const [gvC, gvCtx] = makeCanvas(256, 256);
  const randGv = mulberry32(1111);
  gvCtx.fillStyle = '#b4b9bd';
  gvCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 380; i++) {
    const shade = 155 + Math.floor(randGv() * 55);
    gvCtx.fillStyle = `rgb(${shade},${shade + 2},${shade + 5})`;
    gvCtx.globalAlpha = 0.35;
    gvCtx.fillRect(randGv() * 256, randGv() * 256, 12 + randGv() * 24, 12 + randGv() * 24);
  }
  gvCtx.globalAlpha = 1;

  return {
    pipeRustColor: track(finalizeTexture(pipeC, true, maxAnisotropy, 1, 1)),
    pipeRustBump: track(finalizeTexture(pipeB, false, maxAnisotropy, 1, 1)),
    pipeRustRough: track(finalizeTexture(pipeR, false, maxAnisotropy, 1, 1)),
    valveCreamColor: track(finalizeTexture(vcC, true, maxAnisotropy, 1, 1)),
    valveCreamBump: track(finalizeTexture(vcB, false, maxAnisotropy, 1, 1)),
    concreteColor: track(finalizeTexture(conC, true, maxAnisotropy, 3, 1.5)),
    concreteRough: track(finalizeTexture(conR, false, maxAnisotropy, 3, 1.5)),
    dikeFloorColor: track(finalizeTexture(flC, true, maxAnisotropy, 6, 6)),
    grassBermsColor: track(finalizeTexture(grC, true, maxAnisotropy, 4, 2)),
    asphaltColor: track(finalizeTexture(asC, true, maxAnisotropy, 4, 2)),
    tankShellColor: track(finalizeTexture(tkC, true, maxAnisotropy, 1, 1)),
    tankShellBump: track(finalizeTexture(tkB, false, maxAnisotropy, 1, 1)),
    sphereShellColor: track(finalizeTexture(spC, true, maxAnisotropy, 1, 1)),
    gaugeDialColor: track(finalizeTexture(gdC, true, maxAnisotropy, 1, 1)),
    anacoPlateColor: track(finalizeTexture(anC, true, maxAnisotropy, 1, 1)),
    tagPlateColor: track(finalizeTexture(tpC, true, maxAnisotropy, 1, 1)),
    yellowTapeColor: track(finalizeTexture(ytC, true, maxAnisotropy, 2, 1)),
    galvSteelColor: track(finalizeTexture(gvC, true, maxAnisotropy, 1, 2)),
    disposeAll: () => {
      all.forEach((t) => t.dispose());
    },
  };
}
