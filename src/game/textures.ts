import * as THREE from 'three';

export interface ProceduralTextures {
  oakWood: THREE.CanvasTexture;
  pineWood: THREE.CanvasTexture;
  grassMeadow: THREE.CanvasTexture;
  sandyShore: THREE.CanvasTexture;
  sailStripes: THREE.CanvasTexture;
  waterRipples: THREE.CanvasTexture;
  contactShadow: THREE.CanvasTexture;
}

let cachedTextures: ProceduralTextures | null = null;

function createCanvas(size: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  return [canvas, ctx];
}

function makeWoodTexture(
  baseHex: string,
  grainHex: string,
  highlightHex: string,
): THREE.CanvasTexture {
  const [canvas, ctx] = createCanvas(256);
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 256, 256);

  // Clean storybook toy wood grain bands
  for (let i = 0; i < 20; i++) {
    const y = (i / 20) * 256;
    const h = 4 + ((i * 7) % 7);
    ctx.fillStyle = i % 3 === 0 ? highlightHex : grainHex;
    ctx.globalAlpha = i % 3 === 0 ? 0.2 : 0.24;
    ctx.beginPath();
    ctx.moveTo(0, y);
    for (let x = 0; x <= 256; x += 32) {
      const wave = Math.sin((x / 256) * Math.PI * 2 + i * 0.9) * 3.5;
      ctx.lineTo(x, y + wave);
    }
    ctx.lineTo(256, y + h);
    ctx.lineTo(0, y + h);
    ctx.closePath();
    ctx.fill();
  }

  // Soft wood knots
  ctx.globalAlpha = 0.28;
  ctx.strokeStyle = grainHex;
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.ellipse(88, 96, 18, 8, 0.1, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.ellipse(192, 188, 14, 6, -0.15, 0, Math.PI * 2);
  ctx.stroke();

  ctx.globalAlpha = 1;
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.needsUpdate = true;
  return tex;
}

function makeGrassTexture(): THREE.CanvasTexture {
  const [canvas, ctx] = createCanvas(256);
  // Warm velvety storybook meadow green matching design reference
  ctx.fillStyle = '#92c755';
  ctx.fillRect(0, 0, 256, 256);

  const patches = [
    { x: 48, y: 56, r: 58, c: '#a2d366' },
    { x: 180, y: 84, r: 62, c: '#85ba4a' },
    { x: 112, y: 192, r: 66, c: '#9fd062' },
    { x: 215, y: 215, r: 52, c: '#82b647' },
  ];
  for (const p of patches) {
    const grad = ctx.createRadialGradient(p.x, p.y, 4, p.x, p.y, p.r);
    grad.addColorStop(0, p.c);
    grad.addColorStop(1, 'rgba(146, 199, 85, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2.2, 2.2);
  tex.needsUpdate = true;
  return tex;
}

function makeSandTexture(): THREE.CanvasTexture {
  const [canvas, ctx] = createCanvas(256);
  ctx.fillStyle = '#f2d38a';
  ctx.fillRect(0, 0, 256, 256);

  for (let i = 0; i < 90; i++) {
    const x = (i * 59 + 11) % 256;
    const y = (i * 97 + 23) % 256;
    ctx.fillStyle = i % 2 === 0 ? '#e5bf6e' : '#fae4ad';
    ctx.beginPath();
    ctx.arc(x, y, (i % 2) + 1.3, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 2);
  tex.needsUpdate = true;
  return tex;
}

function makeSailStripesTexture(): THREE.CanvasTexture {
  const [canvas, ctx] = createCanvas(256);
  // Vertical warm red & cream stripes matching the storybook raft sail
  const colors = ['#faf4ea', '#dc4a4a'];
  const stripeW = 256 / 7;
  for (let i = 0; i < 7; i++) {
    ctx.fillStyle = colors[i % 2];
    ctx.fillRect(i * stripeW, 0, stripeW + 1, 256);
  }

  ctx.strokeStyle = 'rgba(0,0,0,0.04)';
  ctx.lineWidth = 1.5;
  for (let y = 0; y < 256; y += 10) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(256, y);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function makeWaterRippleTexture(): THREE.CanvasTexture {
  const [canvas, ctx] = createCanvas(256);
  // Soft luminous pond blue with gentle highlights
  ctx.fillStyle = '#47aef6';
  ctx.fillRect(0, 0, 256, 256);

  const depthGrad = ctx.createRadialGradient(128, 128, 20, 128, 128, 150);
  depthGrad.addColorStop(0, '#3398e6');
  depthGrad.addColorStop(1, 'rgba(71, 174, 246, 0)');
  ctx.fillStyle = depthGrad;
  ctx.fillRect(0, 0, 256, 256);

  // Soft sunlit water streaks & ovals
  const blobs = [
    { x: 64, y: 78, rx: 28, ry: 12, rot: -0.35 },
    { x: 186, y: 142, rx: 32, ry: 13, rot: -0.25 },
    { x: 96, y: 206, rx: 24, ry: 10, rot: -0.4 },
  ];
  for (const b of blobs) {
    ctx.save();
    ctx.translate(b.x, b.y);
    ctx.rotate(b.rot);
    const g = ctx.createRadialGradient(0, 0, 2, 0, 0, b.rx);
    g.addColorStop(0, 'rgba(210, 242, 255, 0.36)');
    g.addColorStop(1, 'rgba(210, 242, 255, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(0, 0, b.rx, b.ry, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(5, 5);
  tex.needsUpdate = true;
  return tex;
}

function makeContactShadowTexture(): THREE.CanvasTexture {
  const [canvas, ctx] = createCanvas(128);
  const grad = ctx.createRadialGradient(64, 64, 8, 64, 64, 60);
  grad.addColorStop(0, 'rgba(20, 38, 22, 0.45)');
  grad.addColorStop(0.55, 'rgba(20, 38, 22, 0.18)');
  grad.addColorStop(1, 'rgba(20, 38, 22, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export function getProceduralTextures(maxAnisotropy = 4): ProceduralTextures {
  if (cachedTextures) return cachedTextures;

  const oakWood = makeWoodTexture('#b67035', '#874b1e', '#d6904f');
  const pineWood = makeWoodTexture('#d8964e', '#ab6a2a', '#eeb472');
  const grassMeadow = makeGrassTexture();
  const sandyShore = makeSandTexture();
  const sailStripes = makeSailStripesTexture();
  const waterRipples = makeWaterRippleTexture();
  const contactShadow = makeContactShadowTexture();

  [
    oakWood,
    pineWood,
    grassMeadow,
    sandyShore,
    sailStripes,
    waterRipples,
  ].forEach((tex) => {
    tex.anisotropy = Math.min(maxAnisotropy, 8);
  });

  cachedTextures = {
    oakWood,
    pineWood,
    grassMeadow,
    sandyShore,
    sailStripes,
    waterRipples,
    contactShadow,
  };

  return cachedTextures;
}
