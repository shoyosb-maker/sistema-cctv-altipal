/* Gemelo digital procedural · Centro Logístico Altipal Girardota
   Escena alterna del mapa territorial (ver geo.js). */
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';

const panel = document.getElementById('map-panel');
const host = document.getElementById('gl-plant');

if (panel && host) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.75));
  renderer.setSize(panel.clientWidth, panel.clientHeight);
  renderer.setClearAlpha(0);
  host.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2(0x040d16, 0.0015);

  const camera = new THREE.PerspectiveCamera(38, panel.clientWidth / panel.clientHeight, 1, 9000);

  scene.add(new THREE.AmbientLight(0x2b6f8f, 2.0));
  const keyLight = new THREE.DirectionalLight(0xa8f4ff, 2.8);
  keyLight.position.set(-320, 520, 340);
  scene.add(keyLight);
  const rimLight = new THREE.DirectionalLight(0x2f6dff, 1.5);
  rimLight.position.set(380, 240, -380);
  scene.add(rimLight);
  const frontLight = new THREE.DirectionalLight(0x9ff6ff, 0.9);
  frontLight.position.set(0, 140, 520);
  scene.add(frontLight);

  /* ---------- texturas de resplandor ---------- */
  function radialTex(stops) {
    const c = document.createElement('canvas');
    c.width = c.height = 256;
    const g = c.getContext('2d');
    const grad = g.createRadialGradient(128, 128, 0, 128, 128, 128);
    stops.forEach(([o, col]) => grad.addColorStop(o, col));
    g.fillStyle = grad;
    g.fillRect(0, 0, 256, 256);
    return new THREE.CanvasTexture(c);
  }
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({
    map: radialTex([[0, 'rgba(34,230,255,.5)'], [0.45, 'rgba(16,110,150,.2)'], [1, 'rgba(4,13,22,0)']]),
    transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending, depthWrite: false
  }));
  halo.scale.set(1500, 560, 1);
  halo.position.set(0, 130, -330);
  scene.add(halo);

  const platform = new THREE.Mesh(
    new THREE.CircleGeometry(460, 72),
    new THREE.MeshBasicMaterial({
      map: radialTex([[0, 'rgba(34,230,255,.42)'], [0.55, 'rgba(18,90,124,.16)'], [1, 'rgba(4,13,22,0)']]),
      transparent: true, opacity: 0.65, blending: THREE.AdditiveBlending, depthWrite: false
    })
  );
  platform.rotation.x = -Math.PI / 2;
  platform.position.y = 0.5;
  scene.add(platform);

  /* ---------- materiales ---------- */
  const wallMat = new THREE.MeshStandardMaterial({ color: 0x275f80, metalness: 0.5, roughness: 0.38, emissive: 0x14658c, emissiveIntensity: 0.55 });
  const roofMat = new THREE.MeshStandardMaterial({ color: 0x0d2a3d, metalness: 0.5, roughness: 0.6, emissive: 0x0a2c40, emissiveIntensity: 0.4 });
  const glassMat = new THREE.MeshStandardMaterial({ color: 0x11425f, metalness: 0.9, roughness: 0.12, emissive: 0x14789e, emissiveIntensity: 0.85, transparent: true, opacity: 0.96 });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x061520, metalness: 0.35, roughness: 0.8 });
  const groundMat = new THREE.MeshStandardMaterial({ color: 0x04121c, metalness: 0.1, roughness: 0.95 });
  const lineMat = new THREE.LineBasicMaterial({ color: 0x7ff3ff, transparent: true, opacity: 0.3 });
  const glowMat = (color, opacity = 1) => new THREE.MeshBasicMaterial({
    color, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false
  });

  function add(mesh, edges = true) {
    scene.add(mesh);
    if (edges) {
      const e = new THREE.LineSegments(new THREE.EdgesGeometry(mesh.geometry), lineMat);
      e.position.copy(mesh.position);
      e.rotation.copy(mesh.rotation);
      scene.add(e);
    }
    return mesh;
  }
  function box(w, h, d, x, y, z, mat, edges = true) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(x, y, z);
    return add(m, edges);
  }
  function bar(w, d, x, z, color, opacity = 0.35) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), glowMat(color, opacity));
    m.rotation.x = -Math.PI / 2;
    m.position.set(x, 0.75, z);
    scene.add(m);
    return m;
  }

  /* ---------- terreno, vía y patio ---------- */
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(6000, 6000), groundMat);
  ground.rotation.x = -Math.PI / 2;
  scene.add(ground);

  const grid = new THREE.GridHelper(1000, 50, 0x1b6c86, 0x0a2433);
  grid.position.y = 0.25;
  grid.material.transparent = true;
  grid.material.opacity = 0.26;
  scene.add(grid);

  box(700, 0.6, 64, 0, 0.4, 116, darkMat, false);
  for (let i = -7; i <= 7; i++) bar(24, 1.4, i * 46, 116, 0x9ff6ff, 0.3);
  box(240, 0.5, 150, 70, 0.45, 40, new THREE.MeshStandardMaterial({ color: 0x081a26, metalness: 0.2, roughness: 0.9 }), false);

  /* marca de Fundaserinco pintada en el parqueadero */
  const yardLogo = new Image();
  yardLogo.onload = () => {
    const c = document.createElement('canvas');
    c.width = 1024;
    c.height = Math.round((1024 * yardLogo.height) / yardLogo.width);
    const g = c.getContext('2d');
    g.shadowColor = 'rgba(150,215,255,.75)';
    g.shadowBlur = 28;
    g.globalAlpha = 0.45;
    g.drawImage(yardLogo, 0, 0, c.width, c.height);
    g.shadowBlur = 0;
    g.globalAlpha = 1;
    g.filter = 'brightness(1.35) saturate(1.15)';
    g.drawImage(yardLogo, 0, 0, c.width, c.height);
    g.filter = 'none';
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 8;
    const decal = new THREE.Mesh(
      new THREE.PlaneGeometry(62, (62 * c.height) / c.width),
      new THREE.MeshBasicMaterial({ map: tex, transparent: true, opacity: 0.94, depthWrite: false, toneMapped: false })
    );
    decal.rotation.x = -Math.PI / 2;
    decal.position.set(-6, 0.75, 56);
    scene.add(decal);
  };
  yardLogo.src = 'assets/fundaserinco-logo.png';

  /* ---------- bodega principal ---------- */
  const WH = { w: 176, h: 38, d: 92, z: -30 };
  box(WH.w, WH.h, WH.d, 0, WH.h / 2, WH.z, wallMat);
  box(WH.w + 8, 1.6, WH.d + 8, 0, WH.h + 0.8, WH.z, roofMat);
  for (let i = -2; i <= 2; i++) box(26, 0.6, 12, i * 34, WH.h + 1.9, WH.z, glowMat(0x66e9ff, 0.55), false);
  for (let i = -1; i <= 1; i++) box(14, 3.4, 8, i * 52, WH.h + 2.6, WH.z - 26, roofMat);

  box(WH.w - 6, 2.6, 0.9, 0, 26, WH.z + WH.d / 2 + 0.3, glowMat(0x9ff6ff, 0.8), false);
  for (let i = -7; i <= 7; i++) {
    box(0.9, WH.h - 5, 0.7, i * 11.6, WH.h / 2 - 0.5, WH.z + WH.d / 2 + 0.35,
      new THREE.MeshBasicMaterial({ color: 0x2a6f8c, transparent: true, opacity: 0.5 }), false);
    box(7.4, 2.4, 0.5, i * 11.6, 33, WH.z + WH.d / 2 + 0.5, glowMat(0x8ff6ff, 0.42), false);
  }
  box(WH.w - 10, 0.9, 0.9, 0, 6, WH.z + WH.d / 2 + 0.3, glowMat(0x57f2c1, 0.5), false);

  /* rótulo */
  const cv = document.createElement('canvas');
  cv.width = 1024; cv.height = 160;
  const ctx = cv.getContext('2d');
  ctx.fillStyle = '#03121d';
  ctx.fillRect(0, 0, 1024, 160);
  ctx.font = 'bold 92px Bahnschrift, Segoe UI, Arial';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#eafcff';
  ctx.fillText('ALTIPAL · GIRARDOTA', 512, 82);
  const sign = new THREE.Mesh(
    new THREE.PlaneGeometry(74, 11.5),
    new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(cv), transparent: true })
  );
  sign.position.set(0, 32.5, WH.z + WH.d / 2 + 1.1);
  scene.add(sign);

  /* ---------- edificio de oficinas ---------- */
  const OF = { w: 56, h: 68, d: 42, x: -92, z: 46 };
  box(OF.w, OF.h, OF.d, OF.x, OF.h / 2, OF.z, glassMat);
  for (let f = 1; f <= 5; f++) {
    box(OF.w + 2.6, 0.7, OF.d + 2.6, OF.x, f * 11, OF.z, glowMat(0x7ff3ff, 0.32), false);
  }
  box(OF.w + 5, 2, OF.d + 5, OF.x, OF.h + 1, OF.z, roofMat);
  for (let i = -2; i <= 2; i++) {
    box(0.7, OF.h - 6, 0.7, OF.x + i * 11, OF.h / 2, OF.z + OF.d / 2 + 0.4, glowMat(0x8ff6ff, 0.32), false);
  }
  box(3, 18, 3, OF.x - 14, OF.h + 10, OF.z, darkMat);
  box(34, 1, 18, OF.x + 4, 11, OF.z + OF.d / 2 + 8, roofMat);
  box(1.3, 11, 1.3, OF.x - 8, 5.5, OF.z + OF.d / 2 + 15, darkMat);
  box(1.3, 11, 1.3, OF.x + 16, 5.5, OF.z + OF.d / 2 + 15, darkMat);

  /* ---------- muelles de carga ---------- */
  for (let i = 0; i < 4; i++) {
    const z = -66 + i * 24;
    box(2.6, 15, 17, 89, 7.5, z, darkMat, false);
    box(3.6, 1.3, 19, 90, 15.6, z, glowMat(0x7ff3ff, 0.55), false);
    box(15, 0.9, 19, 97, 17, z, roofMat);
  }

  /* ---------- flota: ingreso / salida con lectura de placas ---------- */
  const ROAD_Z = 116, LANE_IN = 132, LANE_OUT = 100, GATE_X = -40;

  /* portería */
  box(11, 9, 10, GATE_X - 26, 4.5, ROAD_Z + 26, wallMat);
  box(12, 1.2, 12, GATE_X - 26, 9.6, ROAD_Z + 26, roofMat);
  box(1.8, 1.4, 44, GATE_X, 7.4, ROAD_Z, glowMat(0xffc93c, 0.55), false);
  box(3, 8, 3, GATE_X, 4, ROAD_Z - 24, darkMat);
  box(3, 8, 3, GATE_X, 4, ROAD_Z + 24, darkMat);
  bar(16, 34, GATE_X, ROAD_Z, 0xffc93c, 0.12);

  const FLEET = [
    { plate: 'SKD-482', type: 'Tractomula', company: 'Transportes Andina', driver: 'Jorge Restrepo', dock: 38, berth: 'Muelle 1', dwell: 11 },
    { plate: 'WQP-137', type: 'Camión C3', company: 'Logística del Norte', driver: 'Iván Cárdenas', dock: -12, berth: 'Muelle 2', dwell: 9 },
    { plate: 'NHR-905', type: 'Camión NHR', company: 'Distribuciones Altipal', driver: 'Sandra Ospina', dock: -62, berth: 'Muelle 3', dwell: 13 }
  ];
  const SPEED = 46, GATE_PAUSE = 3.2, EXIT_PAUSE = 2.2;

  function makeTruck() {
    const g = new THREE.Group();
    const part = (w, h, d, x, y, z, mat) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
      m.position.set(x, y, z);
      g.add(m);
      const e = new THREE.LineSegments(new THREE.EdgesGeometry(m.geometry), lineMat);
      e.position.copy(m.position);
      g.add(e);
      return m;
    };
    part(24, 11, 11.5, 0, 6, 0, darkMat);
    part(10, 9, 10.5, 17, 5, 0, wallMat);
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(24, 0.6, 0.9), glowMat(0x57f2c1, 0.35));
    stripe.position.set(0, 10, 6.1);
    g.add(stripe);
    const cab = new THREE.Mesh(new THREE.BoxGeometry(4, 1.2, 10.9), glowMat(0x9ff6ff, 0.6));
    cab.position.set(17, 8.6, 0);
    g.add(cab);
    for (const dx of [-7, 1, 13]) {
      for (const dz of [-4.9, 4.9]) {
        const wheel = new THREE.Mesh(new THREE.CylinderGeometry(2.3, 2.3, 1.5, 10), darkMat);
        wheel.rotation.x = Math.PI / 2;
        wheel.position.set(dx, 2.3, dz);
        g.add(wheel);
      }
    }
    return g;
  }

  const inPath = dock => [[-300, LANE_IN], [-70, LANE_IN], [GATE_X, LANE_IN], [150, LANE_IN], [150, dock], [132, dock]];
  const outPath = dock => [[132, dock], [150, dock], [150, LANE_OUT], [GATE_X, LANE_OUT], [-70, LANE_OUT], [-300, LANE_OUT]];

  const trucks = FLEET.map((f, i) => {
    const obj = makeTruck();
    obj.visible = false;
    obj.position.set(-300, 0, LANE_IN);
    scene.add(obj);
    return Object.assign({}, f, {
      obj, state: 'off', dir: 'in', wait: 3 + i * 12, seg: 0, path: null,
      after: 'go', reject: false, readIn: false, readOut: false
    });
  });

  function vehicleEvent(tr, dir, result) {
    dispatchEvent(new CustomEvent('vehicle-event', {
      detail: {
        plate: tr.plate, type: tr.type, company: tr.company, driver: tr.driver,
        direction: dir, result: result,
        lane: dir === 'in' ? 'Carril 1' : 'Carril 2',
        berth: dir === 'in' && result === 'Autorizado' ? tr.berth : '—',
        gate: dir === 'in' ? 'Portería Norte · Ingreso' : 'Portería Norte · Salida',
        time: new Date().toLocaleTimeString('es-CO', { hour12: false, hour: '2-digit', minute: '2-digit', second: '2-digit' })
      }
    }));
  }

  function atGate(pt) {
    return Math.abs(pt[0] - GATE_X) < 2 && (Math.abs(pt[1] - LANE_IN) < 2 || Math.abs(pt[1] - LANE_OUT) < 2);
  }

  function onWaypoint(tr) {
    const p = tr.path;
    if (tr.seg >= p.length - 1) {
      if (tr.dir === 'in') {
        tr.state = 'dockwait';
        tr.wait = tr.dwell;
        tr.inside = true;
      } else {
        tr.state = 'pause';
        tr.wait = 0.8;
        tr.after = 'off';
      }
      return;
    }
    if (!atGate(p[tr.seg])) return;

    if (tr.dir === 'in' && !tr.readIn) {
      tr.readIn = true;
      if (tr.reject) {
        vehicleEvent(tr, 'in', 'RECHAZADO');
        tr.path = [[GATE_X, LANE_IN], [-70, LANE_IN], [-300, LANE_IN]];
        tr.dir = 'out';
        tr.seg = 0;
        tr.state = 'pause';
        tr.wait = 2.6;
        tr.after = 'go';
      } else {
        vehicleEvent(tr, 'in', 'Autorizado');
        tr.state = 'pause';
        tr.wait = GATE_PAUSE;
        tr.after = 'go';
      }
    } else if (tr.dir === 'out' && !tr.readOut && p[tr.seg][0] === GATE_X && p[tr.seg][1] === LANE_OUT) {
      tr.readOut = true;
      vehicleEvent(tr, 'out', 'Autorizado');
      tr.state = 'pause';
      tr.wait = EXIT_PAUSE;
      tr.after = 'go';
    }
  }

  function stepTruck(tr, dt) {
    if (tr.state === 'off') {
      tr.wait -= dt;
      if (tr.wait > 0) return;
      tr.reject = Math.random() < 0.12;
      tr.pending = false;
      tr.dir = 'in';
      tr.path = inPath(tr.dock);
      tr.seg = 0;
      tr.readIn = false;
      tr.readOut = false;
      tr.state = 'in';
      tr.obj.visible = true;
      tr.obj.position.set(tr.path[0][0], 0, tr.path[0][1]);
      return;
    }

    if (tr.state === 'pause') {
      tr.wait -= dt;
      if (tr.wait > 0) return;
      if (tr.after === 'off') {
        tr.state = 'off';
        tr.obj.visible = false;
        tr.inside = false;
        tr.wait = 24 + Math.random() * 18;
      } else {
        tr.state = tr.dir;
      }
      return;
    }

    if (tr.state === 'dockwait') {
      tr.wait -= dt;
      if (tr.wait > 0) return;
      tr.path = outPath(tr.dock);
      tr.dir = 'out';
      tr.seg = 0;
      tr.state = 'out';
      return;
    }

    const tgt = tr.path[tr.seg + 1];
    if (!tgt) { tr.seg = tr.path.length - 1; onWaypoint(tr); return; }
    const dx = tgt[0] - tr.obj.position.x, dz = tgt[1] - tr.obj.position.z;
    const len = Math.hypot(dx, dz) || 1;
    const step = SPEED * dt;
    tr.obj.rotation.y = Math.atan2(-dz, dx);
    if (len <= step) {
      tr.obj.position.x = tgt[0];
      tr.obj.position.z = tgt[1];
      tr.seg++;
      onWaypoint(tr);
    } else {
      tr.obj.position.x += dx / len * step;
      tr.obj.position.z += dz / len * step;
    }
  }

  /* ---------- cerco perimetral ---------- */
  const fx = 340, fz = 250;
  const corners = [[-fx, -fz], [fx, -fz], [fx, fz], [-fx, fz]];
  const fencePts = [];
  for (let i = 0; i < 4; i++) {
    const a = corners[i], b = corners[(i + 1) % 4];
    fencePts.push(new THREE.Vector3(a[0], 0.6, a[1]), new THREE.Vector3(b[0], 0.6, b[1]));
  }
  scene.add(new THREE.LineSegments(
    new THREE.BufferGeometry().setFromPoints(fencePts),
    new THREE.LineBasicMaterial({ color: 0x22e6ff, transparent: true, opacity: 0.32 })
  ));
  for (let i = 0; i < 4; i++) {
    const a = corners[i], b = corners[(i + 1) % 4];
    for (let k = 0; k <= 8; k++) {
      const px = a[0] + (b[0] - a[0]) * (k / 8);
      const pz = a[1] + (b[1] - a[1]) * (k / 8);
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, 7, 6), darkMat);
      post.position.set(px, 3.5, pz);
      scene.add(post);
    }
  }

  /* ---------- postes de luz ---------- */
  [[-190, 160], [200, 160], [-190, -170], [200, -170]].forEach(([x, z]) => {
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.8, 1.1, 32, 8), darkMat);
    pole.position.set(x, 16, z);
    scene.add(pole);
    const lamp = new THREE.Mesh(new THREE.SphereGeometry(1.7, 12, 12), glowMat(0x9ff6ff, 0.95));
    lamp.position.set(x, 33, z);
    scene.add(lamp);
    const light = new THREE.PointLight(0x7ff3ff, 480, 340, 2);
    light.position.set(x, 30, z);
    scene.add(light);
  });

  /* ---------- arbolado ---------- */
  const leafMat = new THREE.MeshStandardMaterial({ color: 0x0b3a34, emissive: 0x0a2a28, emissiveIntensity: 0.45, roughness: 0.85 });
  function tree(x, z) {
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 1.2, 8, 6), darkMat);
    trunk.position.set(x, 4, z);
    scene.add(trunk);
    const crown = new THREE.Mesh(new THREE.ConeGeometry(7, 16, 7), leafMat);
    crown.position.set(x, 15, z);
    scene.add(crown);
  }
  for (let i = 0; i < 8; i++) tree(-308, -220 + i * 62);
  for (let i = 0; i < 8; i++) tree(-280 + i * 74, -246);
  for (let i = 0; i < 5; i++) tree(300, -180 + i * 70);

  /* ---------- marcador pulsante ---------- */
  const pulse = new THREE.Mesh(
    new THREE.RingGeometry(6, 8, 48),
    new THREE.MeshBasicMaterial({ color: 0x22e6ff, transparent: true, opacity: 0.9, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false })
  );
  pulse.rotation.x = -Math.PI / 2;
  pulse.position.set(70, 1.1, 52);
  scene.add(pulse);

  const beacon = new THREE.Mesh(
    new THREE.CylinderGeometry(0.35, 0.35, 18, 8, 1, true),
    new THREE.MeshBasicMaterial({ color: 0x22e6ff, transparent: true, opacity: 0.2, side: THREE.DoubleSide, depthWrite: false })
  );
  beacon.position.set(70, 10, 52);
  scene.add(beacon);

  /* ---------- etiquetas ---------- */
  const labels = [
    { text: 'BODEGA A', color: '#7ff3ff', pos: new THREE.Vector3(0, 50, WH.z) },
    { text: 'OFICINAS', color: '#57f2c1', pos: new THREE.Vector3(OF.x, 80, OF.z) },
    { text: 'MUELLES', color: '#ffc93c', pos: new THREE.Vector3(104, 26, -14) },
    { text: 'PORTERÍA', color: '#ffc93c', pos: new THREE.Vector3(GATE_X, 30, ROAD_Z + 4) },
    { text: 'CERCO PERIMETRAL', color: '#ff3d9a', pos: new THREE.Vector3(0, 9, -fz) }
  ].map(l => {
    const el = document.createElement('div');
    el.className = 'lbl3d plant-lbl';
    el.textContent = l.text;
    el.style.color = l.color;
    panel.appendChild(el);
    return { el, pos: l.pos };
  });

  /* placas de los vehículos en movimiento */
  const plateLabels = trucks.map(tr => {
    const el = document.createElement('div');
    el.className = 'lbl3d plant-lbl plate-lbl';
    el.textContent = tr.plate;
    panel.appendChild(el);
    return { el, tr };
  });

  const tmp = new THREE.Vector3();
  const tmpV = new THREE.Vector3();
  function updateLabels() {
    const w = panel.clientWidth, h = panel.clientHeight;
    for (const lb of labels) {
      tmp.copy(lb.pos).project(camera);
      const on = tmp.z < 1 && Math.abs(tmp.x) < 1.25 && Math.abs(tmp.y) < 1.25;
      lb.el.style.opacity = on ? '1' : '0';
      lb.el.style.left = ((tmp.x * 0.5 + 0.5) * w).toFixed(1) + 'px';
      lb.el.style.top = ((-tmp.y * 0.5 + 0.5) * h).toFixed(1) + 'px';
    }
    for (const pl of plateLabels) {
      const o = pl.tr.obj;
      const near = o.visible && o.position.x > -170;
      tmpV.set(o.position.x + 4, 24, o.position.z).project(camera);
      const on = near && tmpV.z < 1 && Math.abs(tmpV.x) < 1.15 && Math.abs(tmpV.y) < 1.15;
      pl.el.style.opacity = on ? '1' : '0';
      pl.el.style.left = ((tmpV.x * 0.5 + 0.5) * w).toFixed(1) + 'px';
      pl.el.style.top = ((-tmpV.y * 0.5 + 0.5) * h).toFixed(1) + 'px';
    }
  }

  /* ---------- cámara ---------- */
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.dampingFactor = 0.07;
  controls.minDistance = 60;
  controls.maxDistance = 1600;
  controls.maxPolarAngle = 1.45;
  controls.enablePan = false;

  const VIEWS = {
    planta: { pos: [258, 172, 292], tgt: [0, 16, 0] },
    muelle: { pos: [300, 110, 172], tgt: [95, 16, -14] },
    perimetro: { pos: [-300, 145, -300], tgt: [-14, 14, -24] }
  };

  let tween = null;
  let currentView = 'planta';

  /* en pantallas verticales se reorienta el encuadre: el eje largo del
     complejo pasa a correr en profundidad y la cámara se aleja un poco */
  function portraitView() {
    return camera.aspect < 1.1;
  }
  let portraitMode = null;

  function viewPos(v) {
    const tgt = new THREE.Vector3(...v.tgt);
    const pos = new THREE.Vector3(...v.pos);
    if (!portraitView()) return { pos, tgt };
    const off = pos.clone().sub(tgt);
    off.applyAxisAngle(new THREE.Vector3(0, 1, 0), -0.95);
    off.multiplyScalar(1.55);
    tgt.y -= 30;
    return { pos: off.add(tgt), tgt };
  }

  function focus(name, instant) {
    const v = VIEWS[name] || VIEWS.planta;
    currentView = VIEWS[name] ? name : 'planta';
    const { pos, tgt } = viewPos(v);
    document.querySelectorAll('[data-pview]').forEach(b => b.classList.toggle('on', b.dataset.pview === name));
    if (instant) {
      camera.position.copy(pos);
      controls.target.copy(tgt);
      controls.update();
      return;
    }
    tween = {
      t0: performance.now(), dur: 1500,
      fromPos: camera.position.clone(), toPos: pos,
      fromTarget: controls.target.clone(), toTarget: tgt
    };
  }

  document.querySelectorAll('[data-pview]').forEach(b => {
    b.addEventListener('click', () => focus(b.dataset.pview));
  });

  /* ---------- post-proceso ---------- */
  const composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(scene, camera));
  composer.addPass(new UnrealBloomPass(
    new THREE.Vector2(panel.clientWidth, panel.clientHeight), 1.0, 0.55, 0.18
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
      focus(currentView, true);
    }
    updateLabels();
  }
  new ResizeObserver(resize).observe(panel);
  addEventListener('layout-resize', resize);

  /* ---------- bucle ---------- */
  let active = document.body.dataset.scene !== 'geo' && document.body.dataset.view === 'dashboard';
  window.PlantScene = {
    setActive(v) { active = v; if (v) resize(); },
    focus(k) { focus(k); },
    vehicles() {
      return trucks.map(t => ({
        plate: t.plate, type: t.type, company: t.company,
        inside: !!t.inside, state: t.state
      }));
    }
  };
  addEventListener('scene-change', e => { active = e.detail === 'plant'; });

  const clock = new THREE.Clock();
  let lastT = 0;
  function animate() {
    requestAnimationFrame(animate);
    if (!active) return;
    const t = clock.getElapsedTime();
    const dt = Math.min(0.12, Math.max(0, t - lastT));
    lastT = t;

    if (tween) {
      const k = Math.min(1, (performance.now() - tween.t0) / tween.dur);
      const e = k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2;
      camera.position.lerpVectors(tween.fromPos, tween.toPos, e);
      controls.target.lerpVectors(tween.fromTarget, tween.toTarget, e);
      if (k >= 1) tween = null;
    } else {
      controls.update();
    }

    const p = (t % 3) / 3;
    pulse.scale.setScalar(1 + p * 2.2);
    pulse.material.opacity = 0.85 * (1 - p) + 0.08;
    beacon.material.opacity = 0.16 + 0.12 * Math.sin(t * 2.1);

    updateLabels();
    composer.render();
  }

  /* la flota avanza con su propio reloj para no depender de los FPS */
  let lastStep = performance.now();
  function stepFleet() {
    const now = performance.now();
    let dt = Math.min(1.2, Math.max(0, (now - lastStep) / 1000));
    lastStep = now;
    while (dt > 0.0001) {
      const h = Math.min(0.05, dt);
      for (const tr of trucks) stepTruck(tr, h);
      dt -= h;
    }
  }
  setInterval(stepFleet, 150);

  focus('planta', true);
  resize();
  animate();
}
