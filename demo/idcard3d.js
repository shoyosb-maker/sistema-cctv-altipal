/* Carné de acceso 3D — modelo de Blender + texturas generadas por persona.
 *
 * El modelo (assets/card.glb) se modela en blender/build_card.py: placa
 * biselada con la silueta angular de la credencial y dos caras con UV
 * normalizadas. Aquí se pintan las texturas de cada persona (frente y
 * dorso), se monta la escena three.js y se expone el visor a pantalla
 * completa con giro de 360°, arrastre y selector de carnés.
 */
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

const FONT = 'Bahnschrift, "Bahnschrift SemiCondensed", "Segoe UI", Roboto, sans-serif';
const CW = 1024;
const CH = 1434;                      // 0.714 de proporción, igual que el modelo
const NEON_A = '#22e6ff';
const NEON_B = '#8b5cf6';
const NEON_C = '#ff3d9a';
const INK = '#eaf3ff';
const DIM = 'rgba(196,206,255,.62)';

/* silueta (u derecha, v arriba) — debe coincidir con blender/build_card.py */
const OUTLINE = [
  [0.000, 0.052], [0.000, 0.930], [0.058, 1.000], [0.700, 1.000], [0.752, 0.948],
  [1.000, 0.948], [1.000, 0.062], [0.938, 0.000], [0.300, 0.000], [0.252, 0.052]
];

const hash = seed => {
  let h = 2166136261;
  for (const ch of String(seed)) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619); }
  return () => {
    h ^= h << 13; h >>>= 0; h ^= h >> 17; h ^= h << 5; h >>>= 0;
    return h / 4294967296;
  };
};

/* retratos por credencial y logo de marca; se precargan al iniciar */
const PHOTOS = {
  'OP-01': 'assets/faces/op-01.jpg',
  'MG-01': 'assets/faces/mg-01.jpg',
  'SUP-01': 'assets/faces/sup-01.jpg',
  'CON-02': 'assets/faces/con-02.jpg',
  'SEG-01': 'assets/faces/seg-01.jpg',
  'ADM-01': 'assets/faces/adm-01.jpg'
};
const photos = new Map();
let brandLogo = null;

const loadImage = src => new Promise(resolve => {
  const img = new Image();
  img.onload = () => resolve(img);
  img.onerror = () => resolve(null);
  img.src = src;
});

const assetsReady = Promise.all([
  loadImage('assets/altipal-logo.png').then(img => { brandLogo = img; }),
  ...Object.entries(PHOTOS).map(([id, src]) => loadImage(src).then(img => { if (img) photos.set(id, img); }))
]).then(() => {
  cache.clear();
  if (viewer.open && matFront) applyTextures(viewer.index);
  document.dispatchEvent(new CustomEvent('idcard-assets'));
});

const initialsOf = n => n.split(' ').filter(Boolean).map(w => w[0]).join('').slice(0, 2).toUpperCase();

function spaced(ctx, text, x, y, sp, align) {
  const chars = [...text];
  let total = 0;
  for (const c of chars) total += ctx.measureText(c).width + sp;
  total -= sp;
  let cx = align === 'center' ? x - total / 2 : align === 'right' ? x - total : x;
  for (const c of chars) { ctx.fillText(c, cx, y); cx += ctx.measureText(c).width + sp; }
  return total;
}

function fitFont(ctx, text, maxW, size, weight, family) {
  let s = size;
  for (; s > 12; s -= 2) {
    ctx.font = `${weight || 700} ${s}px ${family || FONT}`;
    if (ctx.measureText(text).width <= maxW) break;
  }
  return s;
}

function frame(ctx, inset, width, stroke) {
  const u = inset / CW;
  ctx.save();
  ctx.beginPath();
  OUTLINE.forEach(([a, b], i) => {
    const x = (a * (1 - 2 * u) + u) * CW;
    const y = (1 - b) * CH;
    if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y);
  });
  ctx.closePath();
  ctx.lineWidth = width;
  ctx.strokeStyle = stroke;
  ctx.stroke();
  ctx.restore();
}

/* ------------------------------------------------------------------ QR */
function qr(ctx, x, y, size, seed) {
  const cells = 25;
  const cell = size / cells;
  const rnd = hash('qr' + seed);
  const m = [];
  for (let r = 0; r < cells; r++) m.push(new Array(cells).fill(0));
  const finder = (ox, oy) => {
    for (let r = 0; r < 7; r++) for (let c = 0; c < 7; c++) {
      const edge = r === 0 || r === 6 || c === 0 || c === 6;
      const core = r >= 2 && r <= 4 && c >= 2 && c <= 4;
      m[oy + r][ox + c] = edge || core ? 1 : 0;
    }
  };
  for (let r = 0; r < cells; r++) for (let c = 0; c < cells; c++) m[r][c] = rnd() > 0.52 ? 1 : 0;
  finder(0, 0); finder(cells - 7, 0); finder(0, cells - 7);
  ctx.save();
  ctx.fillStyle = '#cfe0f2';
  ctx.beginPath();
  ctx.roundRect(x, y, size, size, 10);
  ctx.fill();
  ctx.fillStyle = '#0a0714';
  for (let r = 0; r < cells; r++) for (let c = 0; c < cells; c++) {
    if (m[r][c]) ctx.fillRect(x + c * cell + 0.5, y + r * cell + 0.5, cell - 1, cell - 1);
  }
  ctx.restore();
}

function barcode(ctx, x, y, w, h, seed) {
  const rnd = hash('bar' + seed);
  ctx.save();
  ctx.fillStyle = 'rgba(234,243,255,.9)';
  let cx = x;
  while (cx < x + w) {
    const bar = 1 + Math.floor(rnd() * 4);
    if (rnd() > 0.32) ctx.fillRect(cx, y, bar, h);
    cx += bar + 1 + Math.floor(rnd() * 3);
  }
  ctx.restore();
}

function emblem(ctx, cx, cy, r, color) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.strokeStyle = color;
  ctx.lineWidth = r * 0.11;
  ctx.beginPath(); ctx.arc(0, 0, r * 0.62, 0, Math.PI * 2); ctx.stroke();
  ctx.beginPath(); ctx.arc(0, 0, r * 0.2, 0, Math.PI * 2); ctx.stroke();
  for (let i = 0; i < 4; i++) {
    ctx.save();
    ctx.rotate((Math.PI / 2) * i + Math.PI / 4);
    ctx.beginPath();
    ctx.moveTo(0, -r * 0.7); ctx.lineTo(r * 0.24, -r * 1.16);
    ctx.lineTo(-r * 0.24, -r * 1.16); ctx.closePath();
    ctx.fillStyle = color;
    ctx.fill();
    ctx.restore();
  }
  ctx.restore();
}

/* --------------------------------------------------------- fondo común */
function baseCard(ctx, card, railText) {
  const g = ctx.createLinearGradient(0, 0, CW, CH);
  g.addColorStop(0, '#1a0f36');
  g.addColorStop(0.45, '#0b0818');
  g.addColorStop(1, '#161033');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, CW, CH);

  const halo = ctx.createRadialGradient(CW * 0.25, CH * 0.1, 10, CW * 0.25, CH * 0.1, CH * 0.75);
  halo.addColorStop(0, 'rgba(139,92,246,.42)');
  halo.addColorStop(0.55, 'rgba(34,230,255,.10)');
  halo.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = halo;
  ctx.fillRect(0, 0, CW, CH);

  ctx.save();
  ctx.globalAlpha = 0.5;
  const sheen = ctx.createLinearGradient(0, CH, CW * 0.9, 0);
  sheen.addColorStop(0.32, 'rgba(255,255,255,0)');
  sheen.addColorStop(0.46, 'rgba(255,255,255,.07)');
  sheen.addColorStop(0.52, 'rgba(255,255,255,0)');
  ctx.fillStyle = sheen;
  ctx.fillRect(0, 0, CW, CH);
  ctx.restore();

  /* rejilla tenue */
  ctx.save();
  ctx.strokeStyle = 'rgba(139,92,246,.10)';
  ctx.lineWidth = 1;
  for (let x = 0; x < CW; x += 46) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, CH); ctx.stroke(); }
  for (let y = 0; y < CH; y += 46) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(CW, y); ctx.stroke(); }
  ctx.restore();

  /* marco luminoso */
  ctx.save();
  ctx.shadowColor = NEON_B;
  ctx.shadowBlur = 34;
  frame(ctx, 24, 8, NEON_B);
  ctx.restore();
  frame(ctx, 38, 2, 'rgba(226,232,255,.35)');

  /* guías laterales (riel izquierdo) */
  ctx.save();
  ctx.fillStyle = 'rgba(139,92,246,.16)';
  ctx.fillRect(46, 150, 56, CH - 460);
  ctx.fillStyle = 'rgba(255,255,255,.22)';
  ctx.fillRect(46, 150, 3, CH - 460);
  ctx.restore();

  /* texto vertical del riel */
  ctx.save();
  ctx.translate(96, CH * 0.52);
  ctx.rotate(-Math.PI / 2);
  ctx.fillStyle = '#c9b8ff';
  ctx.shadowColor = NEON_B;
  ctx.shadowBlur = 22;
  ctx.font = `700 46px ${FONT}`;
  ctx.textBaseline = 'middle';
  spaced(ctx, railText, 0, 0, 22, 'center');
  ctx.restore();

  return { card };
}

/* --------------------------------------------------------------- frente */
function paintFront(card) {
  const cv = document.createElement('canvas');
  cv.width = CW; cv.height = CH;
  const ctx = cv.getContext('2d');
  baseCard(ctx, card, 'ALTIPAL');

  /* foto / retrato holográfico */
  const px = 132, py = 118, pw = 660, ph = 900;
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(px, py, pw, ph, [30, 30, 30, 74]);
  const photo = photos.get(card.id);
  if (photo) {
    /* retrato real con recorte "cover" y sesgo hacia el rostro */
    const ar = pw / ph;
    let sw = photo.width, sh = photo.height;
    if (sw / sh > ar) sw = sh * ar; else sh = sw / ar;
    const sx = (photo.width - sw) / 2;
    const sy = Math.max(0, Math.min(photo.height - sh, (photo.height - sh) * 0.3));
    ctx.clip();
    ctx.drawImage(photo, sx, sy, sw, sh, px, py, pw, ph);
    const tint = ctx.createLinearGradient(px, py, px + pw, py + ph);
    tint.addColorStop(0, 'rgba(70,34,138,.38)');
    tint.addColorStop(0.5, 'rgba(56,26,110,.16)');
    tint.addColorStop(1, 'rgba(124,64,224,.32)');
    ctx.fillStyle = tint;
    ctx.fillRect(px, py, pw, ph);
  } else {
    const grad = ctx.createLinearGradient(px, py, px + pw, py + ph);
    grad.addColorStop(0, '#241049');
    grad.addColorStop(0.42, '#6a44c4');
    grad.addColorStop(0.72, '#361a63');
    grad.addColorStop(1, '#120828');
    ctx.fillStyle = grad;
    ctx.fill();
    ctx.clip();
  }
  const light = ctx.createRadialGradient(px + pw * 0.46, py + ph * 0.24, 20, px + pw * 0.46, py + ph * 0.24, pw * 0.9);
  light.addColorStop(0, 'rgba(216,205,255,.18)');
  light.addColorStop(0.5, 'rgba(190,168,255,.09)');
  light.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = light;
  ctx.fillRect(px, py, pw, ph);

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  if (!photo) {
    /* busto holográfico + monograma cuando no hay retrato */
    const bustH = ctx.createLinearGradient(0, py + ph * 0.2, 0, py + ph);
    bustH.addColorStop(0, 'rgba(214,200,255,.26)');
    bustH.addColorStop(0.55, 'rgba(178,150,255,.15)');
    bustH.addColorStop(1, 'rgba(120,80,220,.08)');
    ctx.fillStyle = bustH;
    ctx.beginPath();
    ctx.arc(px + pw / 2, py + ph * 0.34, pw * 0.155, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(px + pw * 0.14, py + ph);
    ctx.quadraticCurveTo(px + pw * 0.5, py + ph * 0.5, px + pw * 0.86, py + ph);
    ctx.closePath();
    ctx.fill();

    const mono = ctx.createLinearGradient(px, py, px + pw, py + ph);
    mono.addColorStop(0, 'rgba(255,255,255,.62)');
    mono.addColorStop(0.6, 'rgba(220,232,255,.44)');
    mono.addColorStop(1, 'rgba(150,120,255,.3)');
    ctx.fillStyle = mono;
    ctx.font = `700 ${ph * 0.11}px ${FONT}`;
    spaced(ctx, initialsOf(card.name), px + pw / 2, py + ph * 0.885, 16, 'center');
  }

  /* arcos de radar sobre el retrato */
  ctx.strokeStyle = photo ? 'rgba(255,255,255,.10)' : 'rgba(255,255,255,.22)';
  ctx.lineWidth = 2;
  for (let i = 1; i <= 3; i++) {
    ctx.beginPath();
    ctx.arc(px + pw / 2, py + ph * 0.44, ph * 0.24 + i * 42, Math.PI * 1.12, Math.PI * 1.88);
    ctx.stroke();
  }

  /* scanlines + barrido */
  ctx.fillStyle = 'rgba(255,255,255,.045)';
  for (let y = py; y < py + ph; y += 4) ctx.fillRect(px, y, pw, 1.6);
  const sweep = ctx.createLinearGradient(0, py + ph * 0.34, 0, py + ph * 0.5);
  sweep.addColorStop(0, 'rgba(34,230,255,0)');
  sweep.addColorStop(0.5, 'rgba(34,230,255,.22)');
  sweep.addColorStop(1, 'rgba(34,230,255,0)');
  ctx.fillStyle = sweep;
  ctx.fillRect(px, py + ph * 0.34, pw, ph * 0.16);

  /* degradado inferior del retrato */
  const fade = ctx.createLinearGradient(0, py + ph * 0.6, 0, py + ph);
  fade.addColorStop(0, 'rgba(10,6,24,0)');
  fade.addColorStop(1, photo ? 'rgba(10,6,24,.58)' : 'rgba(10,6,24,.92)');
  ctx.fillStyle = fade;
  ctx.fillRect(px, py + ph * 0.6, pw, ph * 0.4);
  ctx.restore();

  /* borde neón del retrato */
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(px, py, pw, ph, [30, 30, 30, 74]);
  ctx.lineWidth = 7;
  ctx.strokeStyle = NEON_B;
  ctx.shadowColor = NEON_B;
  ctx.shadowBlur = 30;
  ctx.stroke();
  ctx.restore();

  /* QR + chip inferior del QR */
  qr(ctx, px + 6, py + 16, 172, card.id + card.name);

  /* columna de datos rotada (borde derecho) */
  const rows = [
    ['ID NUMBER', card.id],
    ['ADDRESS', card.area.split('·')[0].trim()],
    ['ISSUE DATE', card.since],
    ['EXPIRED DATE', card.until]
  ];
  ctx.save();
  ctx.textBaseline = 'alphabetic';
  rows.forEach(([label, value], i) => {
    ctx.save();
    ctx.translate(846, 150 + i * 226);
    ctx.rotate(Math.PI / 2);
    ctx.font = `500 26px ${FONT}`;
    ctx.fillStyle = NEON_A;
    ctx.globalAlpha = 0.85;
    spaced(ctx, label, 0, 0, 5, 'left');
    ctx.globalAlpha = 1;
    ctx.font = `600 34px ${FONT}`;
    const w = ctx.measureText(value).width;
    if (w > 176) ctx.font = `600 ${Math.floor(34 * 176 / w)}px ${FONT}`;
    ctx.fillStyle = INK;
    ctx.fillText(value, 0, 42);
    ctx.restore();
  });
  ctx.restore();

  /* glifo superior derecho */
  ctx.save();
  ctx.translate(966, 96);
  ctx.fillStyle = NEON_A;
  ctx.globalAlpha = 0.9;
  for (let i = 0; i < 4; i++) {
    ctx.save();
    ctx.rotate((Math.PI / 2) * i);
    ctx.beginPath();
    ctx.moveTo(0, -30); ctx.lineTo(8, -8); ctx.lineTo(0, 0); ctx.lineTo(-8, -8);
    ctx.closePath(); ctx.fill();
    ctx.restore();
  }
  ctx.restore();

  /* placa de nombre */
  const ny = 1080, nh = 252;
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(132, ny, 660, nh, 26);
  ctx.fillStyle = 'rgba(255,255,255,.075)';
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = 'rgba(255,255,255,.16)';
  ctx.stroke();
  ctx.restore();

  barcode(ctx, 152, ny + 44, 46, nh - 96, card.id);

  ctx.save();
  ctx.fillStyle = NEON_A;
  ctx.font = `500 24px ${FONT}`;
  ctx.globalAlpha = 0.9;
  spaced(ctx, 'NAME', 226, ny + 62, 6, 'left');
  ctx.globalAlpha = 1;

  const nameSize = fitFont(ctx, card.name.toUpperCase(), 520, 76, 700);
  ctx.font = `700 ${nameSize}px ${FONT}`;
  ctx.fillStyle = '#fff';
  ctx.shadowColor = 'rgba(139,92,246,.85)';
  ctx.shadowBlur = 26;
  ctx.fillText(card.name.toUpperCase(), 226, ny + 62 + nameSize * 0.95);
  ctx.shadowBlur = 0;

  ctx.font = `500 22px ${FONT}`;
  ctx.fillStyle = NEON_A;
  spaced(ctx, 'CARGO', 226, ny + 182, 6, 'left');
  ctx.font = `600 30px ${FONT}`;
  ctx.fillStyle = 'rgba(234,243,255,.92)';
  ctx.fillText(card.role, 226, ny + 220);
  ctx.restore();

  /* emblema y logo de marca inferior derecho */
  emblem(ctx, 858, 1112, 62, 'rgba(234,243,255,.9)');
  if (brandLogo) {
    const lw = 172;
    const lh = Math.round((brandLogo.height / brandLogo.width) * lw);
    ctx.save();
    ctx.globalAlpha = 0.96;
    ctx.drawImage(brandLogo, 858 - lw / 2, 1196, lw, lh);
    ctx.restore();
    ctx.save();
    ctx.fillStyle = DIM;
    ctx.font = `500 16px ${FONT}`;
    ctx.textAlign = 'center';
    spaced(ctx, 'SISTEMA CCTV', 858, 1196 + lh + 26, 5, 'center');
    ctx.restore();
  } else {
    ctx.save();
    ctx.fillStyle = INK;
    ctx.font = `700 34px ${FONT}`;
    ctx.textAlign = 'center';
    spaced(ctx, 'ALTIPAL', 890, 1290, 8, 'center');
    ctx.font = `500 20px ${FONT}`;
    ctx.fillStyle = DIM;
    spaced(ctx, 'CCTV', 890, 1322, 8, 'center');
    ctx.restore();
  }

  /* pie */
  ctx.save();
  ctx.fillStyle = DIM;
  ctx.font = `500 18px ${FONT}`;
  spaced(ctx, '© 2026 ALTIPAL · CENTRO LOGÍSTICO GIRARDOTA', CW * 0.615, CH - 40, 3.5, 'center');
  ctx.restore();

  return cv;
}

/* ---------------------------------------------------------------- dorso */
function paintBack(card) {
  const cv = document.createElement('canvas');
  cv.width = CW; cv.height = CH;
  const ctx = cv.getContext('2d');
  baseCard(ctx, card, 'ACCESO');

  /* banda magnética */
  ctx.save();
  ctx.fillStyle = 'rgba(4,4,10,.92)';
  ctx.fillRect(60, 120, CW - 120, 86);
  ctx.fillStyle = 'rgba(255,255,255,.05)';
  for (let x = 60; x < CW - 60; x += 8) ctx.fillRect(x, 120, 3, 86);
  ctx.restore();

  ctx.save();
  ctx.fillStyle = NEON_A;
  ctx.font = `500 24px ${FONT}`;
  spaced(ctx, 'CREDENCIAL DE ACCESO', 168, 282, 6, 'left');
  ctx.fillStyle = '#fff';
  ctx.font = `700 44px ${FONT}`;
  ctx.fillText(card.id, 168, 336);
  ctx.restore();

  const rows = [
    ['DOCUMENTO', card.doc],
    ['EMPRESA', card.company],
    ['ROL', card.role],
    ['ZONA', card.area],
    ['NIVEL', card.level],
    ['VIGENCIA', card.until],
    ['BIOMETRÍA', 'Registrada']
  ];
  ctx.save();
  rows.forEach(([label, value], i) => {
    const y = 430 + i * 84;
    ctx.fillStyle = 'rgba(196,206,255,.66)';
    ctx.font = `500 24px ${FONT}`;
    spaced(ctx, label, 168, y, 4, 'left');
    ctx.textAlign = 'right';
    ctx.fillStyle = INK;
    ctx.font = `600 27px ${FONT}`;
    ctx.fillText(value, 892, y);
    ctx.textAlign = 'left';
    ctx.strokeStyle = 'rgba(255,255,255,.08)';
    ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(168, y + 30); ctx.lineTo(892, y + 30); ctx.stroke();
  });
  ctx.restore();

  /* firma autorizada */
  ctx.save();
  ctx.strokeStyle = 'rgba(34,230,255,.55)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(168, 1104);
  ctx.bezierCurveTo(246, 1058, 286, 1136, 356, 1092);
  ctx.bezierCurveTo(404, 1062, 432, 1112, 506, 1086);
  ctx.stroke();
  ctx.fillStyle = DIM;
  ctx.font = `500 22px ${FONT}`;
  spaced(ctx, 'SEGURIDAD Y CONTROL', 168, 1152, 4, 'left');
  ctx.restore();

  ctx.save();
  ctx.fillStyle = 'rgba(255,255,255,.06)';
  ctx.beginPath(); ctx.roundRect(580, 1040, 312, 128, 20); ctx.fill();
  ctx.restore();
  qr(ctx, 612, 1058, 92, card.id + 'back');

  barcode(ctx, 168, 1214, CW - 300, 92, card.id + 'b');

  ctx.save();
  ctx.fillStyle = DIM;
  ctx.font = `500 17px ${FONT}`;
  spaced(ctx, 'PROPIEDAD DE ALTIPAL · VÁLIDA SOLO CON DOCUMENTO', CW * 0.5, 1342, 3, 'center');
  ctx.restore();

  return cv;
}

/* --------------------------------------------------- caché de texturas */
const cache = new Map();
function faces(card) {
  if (!cache.has(card.id)) cache.set(card.id, { front: paintFront(card), back: paintBack(card) });
  return cache.get(card.id);
}

/* ------------------------------------------------------------ visor 3D */
const CAM_Z = 3.35;

const viewer = {
  open: false,
  ready: false,
  index: 0,
  cards: [],
  yaw: 0,
  dragging: false,
  vel: 0,
  raf: 0
};

let renderer, scene, camera, cardGroup, matFront, matBack, el, clock;

function buildFallbackCard() {
  const g = new THREE.Group();
  const shape = new THREE.Shape(OUTLINE.map(([u, v]) => new THREE.Vector2((u - 0.5) * 0.9, (v - 0.5) * 1.26)));
  const geo = new THREE.ExtrudeGeometry(shape, { depth: 0.018, bevelEnabled: true, bevelSize: 0.005, bevelThickness: 0.003, bevelSegments: 2, curveSegments: 1 });
  geo.translate(0, 0, -0.009);
  geo.rotateX(-Math.PI / 2);
  const body = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: 0x0a0714, metalness: 0.9, roughness: 0.34 }));
  g.add(body);
  const planeGeo = new THREE.PlaneGeometry(0.88, 1.24);
  matFront = new THREE.MeshStandardMaterial({ metalness: 0.1, roughness: 0.42, side: THREE.DoubleSide });
  matBack = new THREE.MeshStandardMaterial({ metalness: 0.1, roughness: 0.42, side: THREE.DoubleSide });
  const f = new THREE.Mesh(planeGeo, matFront);
  f.position.z = 0.0096;
  const b = new THREE.Mesh(planeGeo, matBack);
  b.position.z = -0.0096;
  b.rotation.y = Math.PI;
  g.add(f, b);
  return g;
}

function applyTextures(i) {
  const card = viewer.cards[i];
  if (!card || !matFront) return;
  const f = faces(card);
  const mk = cv => {
    const t = new THREE.CanvasTexture(cv);
    t.colorSpace = THREE.SRGBColorSpace;
    t.flipY = false;                 // UV del glTF: v=0 es la parte superior de la imagen
    t.anisotropy = renderer ? renderer.capabilities.getMaxAnisotropy() : 4;
    return t;
  };
  if (matFront.map) matFront.map.dispose();
  if (matBack.map) matBack.map.dispose();
  matFront.map = mk(f.front);
  matBack.map = mk(f.back);
  matFront.emissiveMap = matFront.map;
  matBack.emissiveMap = matBack.map;
  matFront.needsUpdate = true;
  matBack.needsUpdate = true;
}

function fitCard() {
  if (!cardGroup || !camera) return;
  const vH = 2 * Math.tan((camera.fov * Math.PI) / 360) * CAM_Z;
  const vW = vH * camera.aspect;
  const narrow = innerWidth < 900;
  const targetH = vH * (narrow ? 0.52 : 0.76);
  const targetW = vW * (narrow ? 0.62 : 0.34);
  cardGroup.scale.setScalar(Math.min(targetH / 1.26, targetW / 0.9));
}

function renderLoop() {
  viewer.raf = requestAnimationFrame(renderLoop);
  const dt = Math.min(clock.getDelta(), 0.05);
  if (!viewer.dragging) {
    viewer.yaw += dt * 0.30 + viewer.vel;
    viewer.vel *= 0.94;
  }
  if (cardGroup) {
    cardGroup.rotation.y = viewer.yaw;
    cardGroup.rotation.x = -0.045 + Math.sin(performance.now() / 2600) * 0.035;
    cardGroup.position.y = Math.sin(performance.now() / 3000) * 0.012;
  }
  renderer.render(scene, camera);
}

function buildScene() {
  el = document.getElementById('id3d-canvas');
  renderer = new THREE.WebGLRenderer({ canvas: el, antialias: true, alpha: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
  renderer.toneMapping = THREE.NoToneMapping;

  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(38, 1, 0.1, 60);
  camera.position.set(0, 0, CAM_Z);

  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;

  scene.add(new THREE.AmbientLight(0xd8e6ff, 0.45));
  const key = new THREE.DirectionalLight(0xffffff, 0.75);
  key.position.set(-1.4, 1.8, 3.2);
  scene.add(key);
  const fill = new THREE.DirectionalLight(0xbfd4ff, 0.35);
  fill.position.set(1.6, -1.2, 2.4);
  scene.add(fill);
  const rimA = new THREE.PointLight(0x22e6ff, 6, 12);
  rimA.position.set(-2.4, -0.8, 1.5);
  scene.add(rimA);
  const rimB = new THREE.PointLight(0xff3d9a, 5, 12);
  rimB.position.set(2.5, 1.0, -1.8);
  scene.add(rimB);

  const halo = document.createElement('canvas');
  halo.width = halo.height = 256;
  const hc = halo.getContext('2d');
  const hg = hc.createRadialGradient(128, 128, 8, 128, 128, 126);
  hg.addColorStop(0, 'rgba(139,92,246,.5)');
  hg.addColorStop(0.5, 'rgba(34,230,255,.14)');
  hg.addColorStop(1, 'rgba(0,0,0,0)');
  hc.fillStyle = hg;
  hc.fillRect(0, 0, 256, 256);
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({
    map: new THREE.CanvasTexture(halo), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true
  }));
  sprite.scale.set(4.2, 4.2, 1);
  sprite.position.z = -0.6;
  scene.add(sprite);

  /* sin post-proceso: el brillo viene de los materiales emisivos y del halo,
     así el lienzo es transparente en cualquier GPU (incluido render por software) */
  clock = new THREE.Clock();

  const loader = new GLTFLoader();
  loader.load('assets/card.glb', gltf => {
    cardGroup = gltf.scene;
    cardGroup.traverse(o => {
      if (!o.isMesh) return;
      const name = (o.material && o.material.name) || '';
      if (name === 'CardFront' || name === 'CardBack') {
        const m = new THREE.MeshStandardMaterial({
          metalness: 0.10, roughness: 0.46, side: THREE.DoubleSide,
          emissive: 0xffffff, emissiveIntensity: 0.86, envMapIntensity: 0.35
        });
        o.material = m;
        if (name === 'CardFront') matFront = m; else matBack = m;
      } else if (name === 'CardGlow') {
        o.material = new THREE.MeshBasicMaterial({ color: 0x9a6bff, transparent: true, opacity: 0.85 });
      } else if (name === 'CardFrame') {
        o.material = new THREE.MeshStandardMaterial({
          color: 0x93a2b8, metalness: 0.95, roughness: 0.42, envMapIntensity: 0.75
        });
      }
    });
    scene.add(cardGroup);
    applyTextures(viewer.index);
    fitCard();
    viewer.ready = true;
    document.getElementById('id3d-view').classList.add('loaded');
  }, undefined, () => {
    cardGroup = buildFallbackCard();
    scene.add(cardGroup);
    applyTextures(viewer.index);
    fitCard();
    viewer.ready = true;
    document.getElementById('id3d-view').classList.add('loaded');
  });

  const onResize = () => {
    if (!renderer) return;
    const w = el.clientWidth || innerWidth;
    const h = el.clientHeight || innerHeight;
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setSize(w, h, false);
    fitCard();
  };
  addEventListener('resize', onResize);
  onResize();

  /* arrastre para girar */
  let lastX = 0, lastT = 0;
  el.addEventListener('pointerdown', e => {
    viewer.dragging = true; lastX = e.clientX; lastT = performance.now(); viewer.vel = 0;
    el.setPointerCapture(e.pointerId);
  });
  el.addEventListener('pointermove', e => {
    if (!viewer.dragging) return;
    const now = performance.now();
    const dx = e.clientX - lastX;
    viewer.yaw += dx * 0.012;
    viewer.vel = Math.max(-0.16, Math.min(0.16, (dx * 0.012) / Math.max(16, now - lastT)));
    lastX = e.clientX; lastT = now;
  });
  const endDrag = () => { viewer.dragging = false; };
  el.addEventListener('pointerup', endDrag);
  el.addEventListener('pointercancel', endDrag);
  el.addEventListener('pointerleave', endDrag);
}

/* ------------------------------------------------------------ interfaz */
function paintInfo() {
  const c = viewer.cards[viewer.index];
  if (!c) return;
  const set = (sel, val) => { const n = document.querySelector(sel); if (n) n.textContent = val; };
  set('#idv-name', c.name);
  set('#idv-role', c.role + ' · ' + c.company);
  set('#idv-count', (viewer.index + 1) + ' / ' + viewer.cards.length);
  const meta = document.getElementById('idv-meta');
  if (meta) {
    meta.innerHTML = [[c.id, 'ID'], [c.level, 'Nivel'], [c.until, 'Vence'], [c.area, 'Zona']]
      .map(([v, k]) => `<div><b>${v}</b><span>${k}</span></div>`).join('');
  }
  const roles = document.getElementById('idv-roles');
  if (roles) {
    roles.innerHTML = viewer.cards.map((x, i) =>
      `<button type="button" class="${i === viewer.index ? 'on' : ''}" data-idv-role="${i}">${x.id}</button>`).join('');
  }
}

function setIndex(i) {
  if (!viewer.cards.length) return;
  viewer.index = ((i % viewer.cards.length) + viewer.cards.length) % viewer.cards.length;
  applyTextures(viewer.index);
  paintInfo();
  viewer.yaw = 0;
  document.dispatchEvent(new CustomEvent('idcard-change', { detail: viewer.index }));
}

function openViewer(index) {
  const box = document.getElementById('id3d-view');
  if (!box) return;
  if (typeof index === 'number') viewer.index = index;
  box.classList.add('on');
  viewer.open = true;
  paintInfo();
  if (!renderer) buildScene(); else { applyTextures(viewer.index); fitCard(); }
  if (!viewer.raf) { clock.getDelta(); renderLoop(); }
}

function closeViewer() {
  const box = document.getElementById('id3d-view');
  if (box) box.classList.remove('on');
  viewer.open = false;
  cancelAnimationFrame(viewer.raf);
  viewer.raf = 0;
}

function init(cards) {
  viewer.cards = cards || [];
  const box = document.getElementById('id3d-view');
  if (!box) return;

  document.getElementById('idv-x').addEventListener('click', closeViewer);
  document.getElementById('idv-prev').addEventListener('click', () => setIndex(viewer.index - 1));
  document.getElementById('idv-next').addEventListener('click', () => setIndex(viewer.index + 1));
  document.getElementById('idv-roles').addEventListener('click', e => {
    const btn = e.target.closest('[data-idv-role]');
    if (btn) setIndex(+btn.dataset.idvRole);
  });
  box.addEventListener('click', e => { if (e.target === box) closeViewer(); });
  addEventListener('keydown', e => {
    if (!viewer.open) return;
    if (e.key === 'Escape') closeViewer();
    if (e.key === 'ArrowLeft') setIndex(viewer.index - 1);
    if (e.key === 'ArrowRight') setIndex(viewer.index + 1);
  });
}

window.IdCard3D = {
  init,
  open: openViewer,
  close: closeViewer,
  setIndex,
  isOpen: () => viewer.open,
  faceUrl(card, side) {
    const f = faces(card);
    const key = side === 'back' ? 'urlBack' : 'urlFront';
    if (!f[key]) f[key] = (side === 'back' ? f.back : f.front).toDataURL('image/jpeg', 0.86);
    return f[key];
  }
};
