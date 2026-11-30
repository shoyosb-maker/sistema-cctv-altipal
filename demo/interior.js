/* Simulador de interior · dos plantas, 20 personas con roles.
   Planta 1: operación logística · Planta 2: área administrativa.
   Radar en tiempo real + detección de comportamiento anómalo. */
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';

const panel = document.getElementById('map-panel');
const host = document.getElementById('gl-interior');

const F2 = 18;               // altura de la planta 2
const HALF = F2 / 2;

/* Sectores planta 1 (operación) */
const SECTORS1 = [
  { id: 'MUELLE', x: 98, z: 0, w: 40, d: 152, color: 0x22e6ff },
  { id: 'BODEGA A', x: -60, z: -45, w: 110, d: 62, color: 0x57f2c1 },
  { id: 'BODEGA B', x: -60, z: 45, w: 110, d: 62, color: 0x57f2c1 },
  { id: 'PASILLO', x: 2, z: 0, w: 28, d: 152, color: 0x7ff3ff },
  { id: 'OFICINAS', x: 45, z: -45, w: 50, d: 50, color: 0x9df6ff },
  { id: 'CAFETERÍA', x: 45, z: 45, w: 50, d: 50, color: 0xffc93c },
  { id: 'C. ELÉCTRICO', x: 45, z: 0, w: 50, d: 16, color: 0xff3d9a }
];

/* Sectores planta 2 (administrativa) */
const SECTORS2 = [
  { id: 'DIRECCIÓN', x: 37, z: -53, w: 34, d: 34, color: 0x9df6ff },
  { id: 'SALA DE JUNTAS', x: 86, z: -53, w: 52, d: 34, color: 0x7ff3ff },
  { id: 'ADMINISTRACIÓN', x: 66, z: 0, w: 92, d: 56, color: 0x57f2c1 },
  { id: 'BIENESTAR', x: 37, z: 53, w: 34, d: 34, color: 0xffc93c },
  { id: 'GERENCIA', x: 77, z: 53, w: 34, d: 34, color: 0xff3d9a }
];

const CAMERA_BY_SECTOR = {
  'BODEGA A': 'CAM-BOD-A-07',
  'BODEGA B': 'CAM-BOD-B-11',
  'PASILLO': 'CAM-PAS-A12',
  'MUELLE': 'CAM-MUELLE-03',
  'OFICINAS': 'ACC-OFI-01',
  'CAFETERÍA': 'CAM-CAF-05',
  'C. ELÉCTRICO': 'CAM-ELEC-02',
  'DIRECCIÓN': 'CAM-ADM-01',
  'SALA DE JUNTAS': 'CAM-ADM-02',
  'ADMINISTRACIÓN': 'CAM-ADM-03',
  'BIENESTAR': 'CAM-ADM-04',
  'GERENCIA': 'CAM-ADM-05'
};

/* Escaleras entre plantas (x fijo, suben de z0 a z1) */
const STAIRS = {
  A: { x: 7, z0: -30, z1: -12 },
  B: { x: 7, z0: 12, z1: 30 }
};

/* 20 personas: 10 en operación (piso 1) + 10 en administración (piso 2).
   Rutas ortogonales por pasillos: ningún tramo cruza estanterías, oficinas ni mobiliario. */
const PEOPLE = [
  { id: 'OP-01', name: 'Juan Pérez', role: 'Operario de picking', speed: 15,
    nodes: [[-110, 0, 1], [-110, -60, 1], [-110, 0, 1], [-85, 0, 1], [-85, -60, 1], [-85, 0, 1], [-59, 0, 1], [-59, -60, 1], [-59, 0, 1], [-33, 0, 1], [-7, 0, 1], [-7, -16, 1], [15, -16, 1], [95, -16, 1], [95, 0, 1], [15, -16, 1], [-7, -16, 1], [-7, 0, 1]] },
  { id: 'OP-02', name: 'Carla Mendoza', role: 'Operario de picking', speed: 14,
    nodes: [[-110, 0, 1], [-110, 60, 1], [-110, 0, 1], [-85, 0, 1], [-85, 60, 1], [-85, 0, 1], [-59, 0, 1], [-59, 60, 1], [-59, 0, 1], [-7, 0, 1], [-7, 16, 1], [15, 16, 1], [95, 16, 1], [95, 0, 1], [15, 16, 1], [-7, 16, 1], [-7, 0, 1]] },
  { id: 'MG-01', name: 'Luis Rojas', role: 'Montacarguista', speed: 11,
    nodes: [[95, 0, 1], [95, -16, 1], [15, -16, 1], [-7, -16, 1], [-7, 0, 1], [-33, 0, 1], [-33, -60, 1], [-33, 0, 1], [-7, 0, 1], [-7, -16, 1], [15, -16, 1], [95, -16, 1], [95, 0, 1]] },
  { id: 'MG-02', name: 'Diana Salas', role: 'Montacarguista', speed: 11,
    nodes: [[95, 0, 1], [95, 16, 1], [15, 16, 1], [-7, 16, 1], [-7, 0, 1], [-59, 0, 1], [-59, 60, 1], [-59, 0, 1], [-7, 0, 1], [-7, 16, 1], [15, 16, 1], [95, 16, 1], [95, 0, 1]] },
  { id: 'SUP-01', name: 'Andrés Gil', role: 'Supervisor de turno', speed: 13,
    nodes: [[15, -45, 1], [15, -16, 1], [15, 0, 1], [15, 16, 1], [15, 45, 1], [15, 16, 1], [15, 0, 1], [15, -16, 1], [95, -16, 1], [95, 0, 1], [95, 16, 1], [15, 16, 1], [15, 0, 1], [15, -45, 1]] },
  { id: 'AUD-01', name: 'Marta Ruiz', role: 'Auditor de inventario', speed: 12,
    nodes: [[-110, 0, 1], [-110, -60, 1], [-110, 0, 1], [-110, 60, 1], [-110, 0, 1], [-33, 0, 1], [-33, -60, 1], [-33, 0, 1], [-33, 60, 1], [-33, 0, 1]] },
  { id: 'CON-01', name: 'Pedro Vargas', role: 'Contratista de aseo', speed: 12,
    nodes: [[15, 45, 1], [15, 0, 1], [15, -45, 1], [15, -16, 1], [-7, -16, 1], [-7, 0, 1], [-7, 60, 1], [-7, 0, 1], [-7, -16, 1], [15, -16, 1], [15, 45, 1]] },
  { id: 'CON-02', name: 'Sandra Cano', role: 'Contratista de mantenimiento', speed: 12,
    nodes: [[15, 0, 1], [15, 25, 1], [15, 55, 1], [15, 16, 1], [15, 0, 1], [-7, 0, 1], [-7, 35, 1], [-7, 0, 1], [15, 0, 1]] },
  { id: 'SEG-01', name: 'Óscar Díaz', role: 'Vigilante de seguridad', speed: 14,
    nodes: [[95, 0, 1], [95, -76, 1], [15, -76, 1], [-7, -76, 1], [-7, 0, 1], [-110, 0, 1], [-110, -76, 1], [-110, 0, 1], [-7, 0, 1], [-7, 76, 1], [15, 76, 1], [95, 76, 1], [95, 0, 1]] },
  { id: 'OP-03', name: 'Laura Ríos', role: 'Operario de despacho', speed: 14,
    nodes: [[95, -30, 1], [95, 0, 1], [95, 30, 1], [95, 16, 1], [15, 16, 1], [15, 0, 1], [15, 16, 1], [95, 16, 1], [95, 0, 1], [95, -30, 1]] },

  { id: 'ADM-01', name: 'Camila Torres', role: 'Gerente de operaciones', speed: 12,
    nodes: [[16, -32, 2], [58, -32, 2], [58, -44, 2], [30, -44, 2], [24, -44, 2], [24, -32, 2], [16, -32, 2]] },
  { id: 'ADM-02', name: 'Sofía Herrera', role: 'Coordinadora de logística', speed: 13,
    nodes: [[16, -12, 2], [16, -32, 2], [106, -32, 2], [106, 32, 2], [16, 32, 2], [16, 30, 2], [10, 12, 1], [15, 12, 1], [15, 16, 1], [95, 16, 1], [95, -16, 1], [15, -16, 1], [15, 12, 1], [10, 12, 1], [16, 30, 2], [16, -12, 2]] },
  { id: 'ADM-03', name: 'Daniel Ospina', role: 'Analista de inventarios', speed: 12,
    nodes: [[16, -12, 2], [10, -30, 1], [-7, -30, 1], [-7, 0, 1], [-33, 0, 1], [-33, -45, 1], [-33, 0, 1], [-7, 0, 1], [-7, -30, 1], [10, -30, 1], [16, -12, 2], [24, -32, 2], [16, -32, 2]] },
  { id: 'ADM-04', name: 'Valentina Cruz', role: 'Auxiliar administrativo', speed: 11,
    nodes: [[24, 24, 2], [24, -24, 2], [106, -24, 2], [106, 24, 2], [24, 24, 2]] },
  { id: 'ADM-05', name: 'Ricardo Peña', role: 'Jefe de seguridad', speed: 13,
    nodes: [[58, 24, 2], [58, 32, 2], [16, 32, 2], [16, 30, 2], [10, 12, 1], [15, 12, 1], [15, -45, 1], [15, -16, 1], [15, 12, 1], [10, 12, 1], [16, 30, 2], [16, 32, 2], [58, 32, 2], [58, 24, 2]] },
  { id: 'ADM-06', name: 'Natalia Restrepo', role: 'Analista de datos', speed: 11,
    nodes: [[64, -44, 2], [64, -62, 2], [106, -62, 2], [106, -44, 2], [64, -44, 2]] },
  { id: 'ADM-07', name: 'Julián Mora', role: 'Coordinador HSE', speed: 12,
    nodes: [[48, 44, 2], [48, 62, 2], [70, 62, 2], [70, 44, 2], [48, 44, 2]] },
  { id: 'ADM-08', name: 'Paula Cárdenas', role: 'Recepcionista', speed: 10,
    nodes: [[24, -24, 2], [106, -24, 2], [106, 24, 2], [24, 24, 2], [24, -24, 2]] },
  { id: 'ADM-09', name: 'Esteban Ríos', role: 'Contador', speed: 11,
    nodes: [[70, 44, 2], [90, 44, 2], [90, 62, 2], [70, 62, 2], [70, 44, 2]] },
  { id: 'ADM-10', name: 'Mariana Vélez', role: 'Ingeniera de procesos', speed: 12,
    nodes: [[106, -24, 2], [106, 24, 2], [24, 24, 2], [24, -24, 2], [106, -24, 2]] }
];

const ANOMALIES = [
  { type: 'Merodeo prolongado', severity: 'medium', dur: 10 },
  { type: 'Permanencia en zona restringida', severity: 'critical', dur: 9, floor1: true },
  { type: 'Comportamiento errático', severity: 'critical', dur: 8 },
  { type: 'Velocidad anómala en pasillo', severity: 'medium', dur: 7 },
  { type: 'Fuera de ruta asignada', severity: 'medium', dur: 10 }
];

if (panel && host) init();

function init() {
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.75));
  renderer.setSize(panel.clientWidth, panel.clientHeight);
  renderer.setClearAlpha(0);
  host.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(36, panel.clientWidth / panel.clientHeight, 1, 5000);

  scene.add(new THREE.AmbientLight(0x2b6f8f, 2.2));
  const key = new THREE.DirectionalLight(0xa8f4ff, 2.4);
  key.position.set(-120, 420, 200);
  scene.add(key);
  const rim = new THREE.DirectionalLight(0x2f6dff, 1.1);
  rim.position.set(240, 180, -300);
  scene.add(rim);

  const wallMat = new THREE.MeshStandardMaterial({ color: 0x1a4a66, metalness: 0.5, roughness: 0.45, emissive: 0x0e4a66, emissiveIntensity: 0.5 });
  const rackMat = new THREE.MeshStandardMaterial({ color: 0x123c56, metalness: 0.55, roughness: 0.5, emissive: 0x0a3348, emissiveIntensity: 0.45 });
  const glassMat = new THREE.MeshStandardMaterial({ color: 0x0d3450, metalness: 0.85, roughness: 0.15, emissive: 0x14618a, emissiveIntensity: 0.6, transparent: true, opacity: 0.75 });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x061520, metalness: 0.3, roughness: 0.8 });
  const slabMat = new THREE.MeshStandardMaterial({ color: 0x0d3048, metalness: 0.6, roughness: 0.25, emissive: 0x0d4f6e, emissiveIntensity: 0.45, transparent: true, opacity: 0.36, side: THREE.DoubleSide });
  const edgeMat = new THREE.LineBasicMaterial({ color: 0x7ff3ff, transparent: true, opacity: 0.28 });
  const glow = (color, opacity = 1) => new THREE.MeshBasicMaterial({ color, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false });

  function makeGroup() { const g = new THREE.Group(); scene.add(g); return g; }
  const g1 = makeGroup();   // planta 1
  const g2 = makeGroup();   // planta 2

  const tmp = new THREE.Vector3();

  /* etiqueta flotante del incidente */
  const alertEl = document.createElement('div');
  alertEl.className = 'lbl3d interior-lbl alert-lbl';
  alertEl.textContent = '';
  panel.appendChild(alertEl);

  function box(parent, w, h, d, x, y, z, mat, edges = true) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(x, y, z);
    parent.add(m);
    if (edges) {
      const e = new THREE.LineSegments(new THREE.EdgesGeometry(m.geometry), edgeMat);
      e.position.copy(m.position);
      parent.add(e);
    }
    return m;
  }

  /* ---------- piso base ---------- */
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(250, 168), new THREE.MeshStandardMaterial({ color: 0x071a26, metalness: 0.2, roughness: 0.85 }));
  floor.rotation.x = -Math.PI / 2;
  scene.add(floor);

  const grid = new THREE.GridHelper(260, 65, 0x1b6c86, 0x0a2433);
  grid.position.y = 0.2;
  grid.material.transparent = true;
  grid.material.opacity = 0.2;
  scene.add(grid);

  /* ---------- etiquetas de sector ---------- */
  const labels = [];
  function sectorLabels(list, y) {
    const group = y > 9 ? g2 : g1;
    for (const s of list) {
      const zone = new THREE.Mesh(new THREE.PlaneGeometry(s.w, s.d), glow(s.color, 0.07));
      zone.rotation.x = -Math.PI / 2;
      zone.position.set(s.x, y + 0.3, s.z);
      group.add(zone);

      const pts = [
        new THREE.Vector3(-s.w / 2, 0, -s.d / 2), new THREE.Vector3(s.w / 2, 0, -s.d / 2),
        new THREE.Vector3(s.w / 2, 0, s.d / 2), new THREE.Vector3(-s.w / 2, 0, s.d / 2)
      ].map(p => p.add(new THREE.Vector3(s.x, y + 0.4, s.z)));
      group.add(new THREE.LineLoop(
        new THREE.BufferGeometry().setFromPoints(pts),
        new THREE.LineBasicMaterial({ color: s.color, transparent: true, opacity: 0.45 })
      ));

      const el = document.createElement('div');
      el.className = 'lbl3d interior-lbl';
      el.textContent = s.id;
      el.style.color = '#' + s.color.toString(16).padStart(6, '0');
      panel.appendChild(el);
      labels.push({ el, pos: new THREE.Vector3(s.x, y + 13, s.z), floor: y > 9 ? 2 : 1 });
    }
  }
  sectorLabels(SECTORS1, 0);
  sectorLabels(SECTORS2, F2);

  /* ---------- PLANTA 1 ---------- */
  [-98, -72, -46, -20].forEach(x => {
    box(g1, 13, 5, 52, x, 2.6, -45, rackMat);
    box(g1, 13, 5, 52, x, 2.6, 45, rackMat);
  });
  box(g1, 50, 9, 50, 45, 4.6, -45, glassMat);
  box(g1, 50, 6, 50, 45, 3.1, 45, darkMat);
  for (let i = -1; i <= 1; i++) {
    for (let k = 0; k < 2; k++) {
      const t = new THREE.Mesh(new THREE.CylinderGeometry(3, 3, 0.8, 12), wallMat);
      t.position.set(45 + i * 12, 2.4, 45 + k * 14 - 7);
      g1.add(t);
    }
  }
  box(g1, 50, 7, 16, 45, 3.6, 0, darkMat);
  for (let i = -1; i <= 1; i++) box(g1, 9, 4, 6, 45 + i * 14, 3.4, 0, rackMat, false);
  for (let i = -2; i <= 2; i++) {
    box(g1, 4, 9, 18, 118, 4.6, i * 28, darkMat, false);
    box(g1, 6, 1, 20, 120, 9.2, i * 28, glow(0x7ff3ff, 0.5), false);
  }
  box(g1, 250, 7, 3, 0, 3.5, -82, wallMat, false);
  box(g1, 250, 7, 3, 0, 3.5, 82, wallMat, false);
  box(g1, 3, 7, 168, -123, 3.5, 0, wallMat, false);
  box(g1, 3, 7, 168, 123, 3.5, 0, wallMat, false);

  /* ---------- escaleras (peldaños sólidos + descanso) ---------- */
  const stepMat = new THREE.MeshStandardMaterial({ color: 0x0f3b54, metalness: 0.6, roughness: 0.4, emissive: 0x0c4f6c, emissiveIntensity: 0.6 });
  Object.values(STAIRS).forEach(s => {
    const steps = 9;
    const rise = F2 / steps;
    const run = (s.z1 - s.z0) / steps;
    for (let i = 0; i < steps; i++) {
      const h = rise * (i + 1);
      box(g1, 10, h, Math.abs(run) + 0.5, s.x, h / 2, s.z0 + run * (i + 0.5), stepMat, false);
    }
    const dir = Math.sign(s.z1 - s.z0) || 1;
    box(g1, 10, 1.2, 8, s.x, F2 + 0.6, s.z1 + dir * 4, stepMat, false);
    [-5, 5].forEach(dx => {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.35, Math.abs(s.z1 - s.z0) + 9), glow(0x7ff3ff, 0.4));
      rail.position.set(s.x + dx, F2 / 2 + 3.6, (s.z0 + s.z1) / 2 + dir * 2);
      rail.rotation.x = -Math.atan2(F2, s.z1 - s.z0);
      g1.add(rail);
    });
  });

  /* ---------- PLANTA 2: losa administrativa ---------- */
  box(g2, 108, 1.2, 156, 65, F2, 0, slabMat, false);
  g2.add(new THREE.LineLoop(
    new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(11, F2, -78), new THREE.Vector3(119, F2, -78),
      new THREE.Vector3(119, F2, 78), new THREE.Vector3(11, F2, 78)
    ]),
    new THREE.LineBasicMaterial({ color: 0x7ff3ff, transparent: true, opacity: 0.6 })
  ));

  for (let z = -76; z <= 76; z += 8) {
    const p = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.35, 4, 6), darkMat);
    p.position.set(12, F2 + 2, z);
    g2.add(p);
  }
  const railTop = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.4, 154), glow(0x7ff3ff, 0.45));
  railTop.position.set(12, F2 + 4, 0);
  g2.add(railTop);

  /* despachos administrativos */
  for (let r = 0; r < 3; r++) {
    for (let c = 0; c < 6; c++) {
      const x = 30 + c * 13, z = -18 + r * 16;
      box(g2, 9, 1.2, 5, x, F2 + 1.8, z, rackMat, false);
      box(g2, 1.6, 1.6, 1.6, x, F2 + 3.2, z - 1.2, glow(0x8ff6ff, 0.5), false);
      const chair = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 1.5, 1, 8), darkMat);
      chair.position.set(x, F2 + 1.6, z + 4);
      g2.add(chair);
    }
  }
  /* sala de juntas */
  box(g2, 30, 1.4, 10, 86, F2 + 2, -53, rackMat);
  for (let i = -2; i <= 2; i++) {
    for (const dz of [-6, 6]) {
      const chair = new THREE.Mesh(new THREE.CylinderGeometry(1.6, 1.6, 1, 8), darkMat);
      chair.position.set(86 + i * 6, F2 + 1.7, -53 + dz);
      g2.add(chair);
    }
  }
  /* dirección / gerencia / bienestar */
  box(g2, 12, 1.2, 6, 37, F2 + 1.8, -53, rackMat, false);
  box(g2, 12, 1.2, 6, 77, F2 + 1.8, 53, rackMat, false);
  for (let i = 0; i < 3; i++) box(g2, 4, 2, 8, 24 + i * 9, F2 + 1.6, 53, darkMat, false);
  /* divisiones de vidrio */
  box(g2, 0.5, 6, 34, 53, F2 + 3, -53, glassMat, false);
  box(g2, 0.5, 6, 56, 59, F2 + 3, 0, glassMat, false);
  box(g2, 0.5, 6, 34, 59, F2 + 3, 53, glassMat, false);
  /* luminarias */
  for (let i = -3; i <= 3; i++) box(g2, 16, 0.4, 1.4, 66, F2 + 9, i * 22, glow(0x9ff6ff, 0.55), false);

  /* ---------- radar ---------- */
  const radarTex = (() => {
    const c = document.createElement('canvas');
    c.width = c.height = 256;
    const g = c.getContext('2d');
    const grd = g.createRadialGradient(128, 128, 0, 128, 128, 128);
    grd.addColorStop(0, 'rgba(34,230,255,.55)');
    grd.addColorStop(0.55, 'rgba(34,230,255,.16)');
    grd.addColorStop(1, 'rgba(34,230,255,0)');
    g.fillStyle = grd;
    g.fillRect(0, 0, 256, 256);
    return new THREE.CanvasTexture(c);
  })();
  const radar = new THREE.Group();
  const sweep = new THREE.Mesh(
    new THREE.CircleGeometry(150, 48, 0, Math.PI / 5),
    new THREE.MeshBasicMaterial({ map: radarTex, transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide })
  );
  sweep.rotation.x = -Math.PI / 2;
  sweep.position.y = 0.5;
  radar.add(sweep);
  scene.add(radar);
  for (const r of [50, 100, 150]) {
    const pts = [];
    for (let i = 0; i <= 72; i++) {
      const a = (i / 72) * Math.PI * 2;
      pts.push(new THREE.Vector3(Math.cos(a) * r, 0.45, Math.sin(a) * r));
    }
    scene.add(new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(pts),
      new THREE.LineBasicMaterial({ color: 0x22e6ff, transparent: true, opacity: 0.12 })));
  }

  /* ---------- rutas con escaleras ---------- */
  function stairRoute(from, to) {
    const s = (from.z + to.z) / 2 < 0 ? STAIRS.A : STAIRS.B;
    const up = to.y > from.y;
    const zEntry = up ? s.z0 : s.z1;
    const zExit = up ? s.z1 : s.z0;
    const pts = [new THREE.Vector3(s.x, from.y, zEntry)];
    const steps = 9;
    for (let k = 1; k <= steps; k++) {
      const t = k / steps;
      pts.push(new THREE.Vector3(s.x, from.y + (to.y - from.y) * t, zEntry + (zExit - zEntry) * t));
    }
    return pts;
  }

  function buildPath(nodes) {
    const out = [new THREE.Vector3(nodes[0][0], (nodes[0][2] - 1) * F2, nodes[0][1])];
    for (let i = 1; i < nodes.length; i++) {
      const [x, z, f] = nodes[i];
      const target = new THREE.Vector3(x, (f - 1) * F2, z);
      const prev = out[out.length - 1];
      if (prev.y !== target.y) out.push(...stairRoute(prev, target));
      out.push(target);
    }
    return out;
  }

  /* ---------- personas ---------- */
  const agents = PEOPLE.map((p, i) => {
    const path = buildPath(p.nodes);
    const pos = path[0].clone();

    const dot = new THREE.Mesh(new THREE.SphereGeometry(2.6, 14, 14), new THREE.MeshBasicMaterial({ color: 0xff4d63 }));
    scene.add(dot);
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(3.4, 4.6, 24),
      new THREE.MeshBasicMaterial({ color: 0xff4d63, transparent: true, opacity: 0.55, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false })
    );
    ring.rotation.x = -Math.PI / 2;
    scene.add(ring);
    const beam = new THREE.Mesh(
      new THREE.CylinderGeometry(0.5, 0.5, 7, 8, 1, true),
      new THREE.MeshBasicMaterial({ color: 0xff4d63, transparent: true, opacity: 0.16, side: THREE.DoubleSide, depthWrite: false })
    );
    scene.add(beam);

    const el = document.createElement('div');
    el.className = 'lbl3d interior-lbl agent-lbl';
    el.textContent = p.name;
    panel.appendChild(el);

    return { ...p, path, pos, idx: 1, wait: 0, dot, ring, beam, el, offset: Math.random() * 6, anomaly: null, phase: i * 0.7, lift: 8 + (i % 3) * 2.6 };
  });

  function sectorAt(x, z, y) {
    const list = y > HALF ? SECTORS2 : SECTORS1;
    for (const s of list) {
      if (Math.abs(x - s.x) <= s.w / 2 && Math.abs(z - s.z) <= s.d / 2) return s.id;
    }
    return y > HALF ? 'ADMINISTRACIÓN' : 'PASILLO';
  }

  /* ---------- filtro de plantas ---------- */
  let floorMode = 'both';
  function applyFloor() {
    g1.visible = floorMode !== '2';
    g2.visible = floorMode !== '1';
    for (const a of agents) {
      const on2 = a.pos.y > HALF;
      const show = floorMode === 'both' || (floorMode === '1' && !on2) || (floorMode === '2' && on2);
      a.dot.visible = show;
      a.ring.visible = show;
      a.beam.visible = show;
      a.el.style.display = show ? '' : 'none';
    }
    for (const lb of labels) {
      if (floorMode === '1' && lb.floor === 2) lb.el.style.display = 'none';
      else if (floorMode === '2' && lb.floor === 1) lb.el.style.display = 'none';
      else lb.el.style.display = '';
    }
  }

  document.querySelectorAll('[data-floor]').forEach(b => {
    b.addEventListener('click', () => {
      floorMode = b.dataset.floor;
      document.querySelectorAll('[data-floor]').forEach(x => x.classList.toggle('on', x === b));
      applyFloor();
    });
  });

  /* ---------- comportamiento ---------- */
  let nextAnomaly = 9 + Math.random() * 6;

  function triggerAnomaly(t) {
    const free = agents.filter(a => !a.anomaly && a.dot.visible);
    if (!free.length) return;
    const agent = free[Math.floor(Math.random() * free.length)];
    const on2 = agent.pos.y > HALF;
    const pool = ANOMALIES.filter(k => !(k.floor1 && on2));
    const kind = pool[Math.floor(Math.random() * pool.length)];
    const sector = sectorAt(agent.pos.x, agent.pos.z, agent.pos.y);

    agent.anomaly = { type: kind.type, until: t + kind.dur, restricted: kind.type === 'Permanencia en zona restringida' };
    if (kind.type === 'Permanencia en zona restringida') agent.restrictedTarget = new THREE.Vector3(45, 0, 0);
    agent.dot.material.color.setHex(0xff3d9a);
    agent.ring.material.color.setHex(0xff3d9a);
    agent.beam.material.color.setHex(0xff3d9a);

    window.dispatchEvent(new CustomEvent('sim-anomaly', {
      detail: {
        personId: agent.id,
        name: agent.name,
        role: agent.role,
        type: kind.type,
        severity: kind.severity,
        sector,
        camera: CAMERA_BY_SECTOR[sector] || 'CAM-PAS-A12',
        floor: on2 ? 2 : 1
      }
    }));
  }

  function resetAgent(a) {
    a.anomaly = null;
    a.restrictedTarget = null;
    a.dot.material.color.setHex(0xff4d63);
    a.ring.material.color.setHex(0xff4d63);
    a.beam.material.color.setHex(0xff4d63);
  }

  function updateAgent(a, dt, t) {
    const an = a.anomaly;

    if (an && an.restricted && a.restrictedTarget) {
      const d = a.restrictedTarget.clone().sub(a.pos);
      if (d.length() > 1.2) a.pos.add(d.normalize().multiplyScalar(Math.min(d.length(), 14 * dt)));
    } else if (!an || an.type !== 'Merodeo prolongado') {
      const target = a.path[a.idx];
      const delta = target.clone().sub(a.pos);
      const dist = delta.length();
      let speed = a.speed;
      if (an && an.type === 'Velocidad anómala en pasillo') speed *= 2.8;
      if (an && an.type === 'Comportamiento errático') speed *= 1.9;
      if (Math.abs(delta.y) > 0.6) speed *= 0.6;

      if (dist < 1.6) {
        a.wait = a.wait || 0.6 + Math.random() * 2.6;
        a.wait -= dt;
        if (a.wait <= 0) {
          a.idx = (a.idx + 1) % a.path.length;
          a.wait = 0;
        }
      } else {
        a.pos.add(delta.normalize().multiplyScalar(Math.min(dist, speed * dt)));
        if (an && an.type === 'Comportamiento errático' && Math.random() < 0.02) {
          a.idx = (a.idx + a.path.length - 1) % a.path.length;
        }
      }
    }

    const bob = an ? 0 : Math.sin(t * 6 + a.phase) * 0.5;
    a.dot.position.set(a.pos.x, a.pos.y + 2.2 + bob, a.pos.z);
    a.ring.position.set(a.pos.x, a.pos.y + 0.8, a.pos.z);
    a.beam.position.set(a.pos.x, a.pos.y + 3.4, a.pos.z);

    if (an) {
      const p = (t % 1.2) / 1.2;
      a.ring.scale.setScalar(1 + p * 1.6);
      a.ring.material.opacity = 0.75 * (1 - p) + 0.2;
      if (t > an.until) resetAgent(a);
    } else {
      a.ring.scale.setScalar(1);
      a.ring.material.opacity = 0.45;
    }
  }

  /* ---------- etiquetas ---------- */
  function updateLabels() {
    const w = panel.clientWidth, h = panel.clientHeight;
    for (const lb of labels) {
      if (lb.el.style.display === 'none') continue;
      tmp.copy(lb.pos).project(camera);
      const on = tmp.z < 1 && Math.abs(tmp.x) < 1.2 && Math.abs(tmp.y) < 1.2;
      lb.el.style.opacity = on ? '1' : '0';
      lb.el.style.left = ((tmp.x * 0.5 + 0.5) * w).toFixed(1) + 'px';
      lb.el.style.top = ((-tmp.y * 0.5 + 0.5) * h).toFixed(1) + 'px';
    }
    for (const a of agents) {
      if (a.el.style.display === 'none') continue;
      tmp.set(a.pos.x, a.pos.y + a.lift, a.pos.z).project(camera);
      const on = tmp.z < 1 && Math.abs(tmp.x) < 1.15 && Math.abs(tmp.y) < 1.15;
      a.el.style.opacity = on ? '1' : '0';
      a.el.style.left = ((tmp.x * 0.5 + 0.5) * w).toFixed(1) + 'px';
      a.el.style.top = ((-tmp.y * 0.5 + 0.5) * h).toFixed(1) + 'px';
      a.el.classList.toggle('bad', !!a.anomaly);
    }
  }

  /* ---------- cámara ---------- */
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.dampingFactor = 0.08;
  controls.minDistance = 60;
  controls.maxDistance = 2200;
  controls.maxPolarAngle = 1.42;
  controls.enablePan = false;

  const VIEWS = {
    radar: { pos: [0, 470, 46], tgt: [0, 6, 16] },
    bodega: { pos: [-150, 200, 235], tgt: [-50, 0, -6] },
    muelle: { pos: [255, 150, 165], tgt: [80, 0, 0] }
  };

  let tween = null;
  let currentIView = 'radar';
  let portraitMode = null;

  /* en vertical el plano no cabe: se aleja la cámara para verlo completo */
  function portraitView() {
    return camera.aspect < 1.1;
  }

  function viewPos(v) {
    const tgt = new THREE.Vector3(...v.tgt);
    const pos = new THREE.Vector3(...v.pos);
    if (!portraitView()) return { pos, tgt };
    const k = Math.min(3.2, 1.02 / camera.aspect);
    return { pos: pos.sub(tgt).multiplyScalar(k).add(tgt), tgt };
  }

  function focus(name, instant) {
    const v = VIEWS[name] || VIEWS.radar;
    currentIView = VIEWS[name] ? name : 'radar';
    const { pos, tgt } = viewPos(v);
    document.querySelectorAll('[data-iview]').forEach(b => b.classList.toggle('on', b.dataset.iview === name));
    if (instant) {
      camera.position.copy(pos);
      controls.target.copy(tgt);
      controls.update();
      return;
    }
    tween = {
      t0: performance.now(), dur: 1400,
      fromPos: camera.position.clone(), toPos: pos,
      fromTarget: controls.target.clone(), toTarget: tgt
    };
  }

  document.querySelectorAll('[data-iview]').forEach(b => {
    b.addEventListener('click', () => focus(b.dataset.iview));
  });

  /* ---------- post-proceso ---------- */
  const composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(scene, camera));
  composer.addPass(new UnrealBloomPass(
    new THREE.Vector2(panel.clientWidth, panel.clientHeight), 1.0, 0.6, 0.18
  ));

  function resize() {
    const w = panel.clientWidth, h = panel.clientHeight;
    if (!w || !h) return;
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setSize(w, h);
    composer.setSize(w, h);
    const pm = portraitView();
    if (pm !== portraitMode) {
      portraitMode = pm;
      focus(currentIView, true);
    }
    updateLabels();
  }
  new ResizeObserver(resize).observe(panel);
  addEventListener('layout-resize', resize);

  /* ---------- API pública ---------- */
  let active = document.body.dataset.scene === 'interior' && document.body.dataset.view === 'dashboard';
  window.InteriorScene = {
    setActive(v) { active = v; if (v) resize(); },
    focus(k) { focus(k, true); },
    floorMode() { return floorMode; },
    route(id) {
      const a = agents.find(x => x.id === id);
      if (!a) return null;
      return a.nodes.map(([x, z, f]) => ({ sector: sectorAt(x, z, (f - 1) * F2), floor: f }));
    },
    debug() {
      return agents.map(a => ({
        id: a.id, x: +a.pos.x.toFixed(1), y: +a.pos.y.toFixed(1), z: +a.pos.z.toFixed(1),
        idx: a.idx, len: a.path.length, tip: a.path[a.idx] ? +a.path[a.idx].y.toFixed(1) : null
      }));
    },
    roster() {
      return agents.map(a => ({
        id: a.id,
        name: a.name,
        role: a.role,
        sector: sectorAt(a.pos.x, a.pos.z, a.pos.y),
        floor: a.pos.y > HALF ? 2 : 1,
        status: a.anomaly ? 'anomaly' : 'normal'
      }));
    }
  };
  addEventListener('scene-change', e => { active = e.detail === 'interior'; });

  /* ---------- bucle ---------- */
  let simT = 0;
  let last = performance.now();
  function animate() {
    requestAnimationFrame(animate);
    const now = performance.now();
    if (!active) { last = now; return; }
    const raw = (now - last) / 1000;
    last = now;
    const dt = Math.min(raw, 0.25);
    simT += raw;
    const t = simT;

    if (tween) {
      const k = Math.min(1, (performance.now() - tween.t0) / tween.dur);
      const e = k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2;
      camera.position.lerpVectors(tween.fromPos, tween.toPos, e);
      controls.target.lerpVectors(tween.fromTarget, tween.toTarget, e);
      if (k >= 1) tween = null;
    } else {
      controls.update();
    }

    radar.rotation.y += dt * 0.9;
    for (const a of agents) updateAgent(a, dt, t);
    applyFloor();

    const bad = agents.find(a => a.anomaly && a.dot.visible);
    if (bad) {
      tmp.set(bad.pos.x, bad.pos.y + 16, bad.pos.z).project(camera);
      alertEl.textContent = '⚠ ' + bad.name + ' · ' + bad.anomaly.type.toUpperCase();
      alertEl.style.opacity = tmp.z < 1 ? '1' : '0';
      alertEl.style.left = ((tmp.x * 0.5 + 0.5) * panel.clientWidth).toFixed(1) + 'px';
      alertEl.style.top = ((-tmp.y * 0.5 + 0.5) * panel.clientHeight).toFixed(1) + 'px';
    } else {
      alertEl.style.opacity = '0';
    }

    if (t > nextAnomaly) {
      triggerAnomaly(t);
      nextAnomaly = t + 16 + Math.random() * 14;
    }

    updateLabels();
    composer.render();
  }

  focus('radar', true);
  applyFloor();
  resize();
  animate();
}
