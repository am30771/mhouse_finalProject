// ══════════════════════════════════════════════════════════════════════════════
//  M House — main.js (Expanded with outdoor area, day/night, animations)
// ══════════════════════════════════════════════════════════════════════════════

// ── RENDERER ──────────────────────────────────────────────────────────────────
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setSize(innerWidth, innerHeight);
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.2;
renderer.outputEncoding = THREE.sRGBEncoding;
document.body.prepend(renderer.domElement);

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(55, innerWidth / innerHeight, 0.1, 200);

// ── TEXTURE LOADER ────────────────────────────────────────────────────────────
const textureLoader = new THREE.TextureLoader();

// Load textures
const brickTexture = textureLoader.load('public/textures/brick.jpg');
const concreteTexture = textureLoader.load('public/textures/concrete.jpg');
const grassTexture = textureLoader.load('public/textures/grass.jpg');

// Configure texture repeat and wrapping
brickTexture.wrapS = brickTexture.wrapT = THREE.RepeatWrapping;
brickTexture.repeat.set(4, 4);

concreteTexture.wrapS = concreteTexture.wrapT = THREE.RepeatWrapping;
concreteTexture.repeat.set(8, 8);

grassTexture.wrapS = grassTexture.wrapT = THREE.RepeatWrapping;
grassTexture.repeat.set(20, 15);

// ── ORBIT CONTROLS ────────────────────────────────────────────────────────────
const controls = new THREE.OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.dampingFactor = 0.05;
controls.minDistance = 3;
controls.maxDistance = 50;
controls.maxPolarAngle = Math.PI / 2.05;
controls.target.set(0, 1.2, 0);

// ── DAY/NIGHT STATE ───────────────────────────────────────────────────────────
let currentTime = 'day';
let timeTransitioning = false;
let transitionProgress = 0;

// ── CLICKABLE OBJECTS ARRAY ──────────────────────────────────────────────────
const clickables = []; // Declare early so chalkboards and lamps can use it

// ── CAMERA PRESETS ────────────────────────────────────────────────────────────
const presets = {
  iso:      { pos: [18, 12, 18], look: [0, 1.5, 0] },
  entrance: { pos: [0, 2.5, 22], look: [0, 1.8, 0] },
  interior: { pos: [5, 3, 8], look: [0, 1.5, -5] },
  outdoor:  { pos: [0, 4, 22], look: [0, 1.5, 14] },
  top:      { pos: [0, 35, 0], look: [0, 0, 0] },
};

let camTarget = { pos: new THREE.Vector3(...presets.iso.pos), look: new THREE.Vector3(...presets.iso.look) };
let camAnimT = 0;
let camAnimating = false;
let camFrom = { pos: new THREE.Vector3(), look: new THREE.Vector3() };
let currentCam = 'iso';

window.cam = function(name) {
  if (!presets[name]) return;
  document.querySelectorAll('.btn').forEach(b => b.classList.remove('active'));
  document.getElementById('b-' + name).classList.add('active');
  currentCam = name;
  camFrom.pos.copy(camera.position);
  camFrom.look.copy(controls.target);
  camTarget.pos.set(...presets[name].pos);
  camTarget.look.set(...presets[name].look);
  camAnimT = 0;
  camAnimating = true;
  controls.enabled = false;
};

camera.position.set(...presets.iso.pos);
controls.target.set(...presets.iso.look);
controls.update();

// ── MATERIAL HELPERS ──────────────────────────────────────────────────────────
function mat(col, rough = 0.7, metal = 0, opts = {}) {
  return new THREE.MeshStandardMaterial({ color: col, roughness: rough, metalness: metal, ...opts });
}

const M = {
  floor: mat(0x9a8870, 0.55),
  floorGrout: mat(0x6a5840, 0.8),
  wallMain: new THREE.MeshStandardMaterial({ 
    map: brickTexture, 
    roughness: 0.85, 
    metalness: 0,
    color: 0x8a7560
  }),
  wallLight: new THREE.MeshStandardMaterial({ 
    map: brickTexture, 
    roughness: 0.8, 
    metalness: 0,
    color: 0x9a8570
  }),
  ceilDark: mat(0x1e1510, 0.95),
  trim: mat(0x1a1208, 0.6, 0.05),
  shelfDark: mat(0x1e1810, 0.5),
  shelfWood: mat(0x5a3e28, 0.55),
  woodMed: mat(0x6b4c30, 0.6),
  steelBrush: mat(0x888880, 0.25, 0.8),
  steelDark: mat(0x3a3830, 0.3, 0.7),
  brass: mat(0xb08030, 0.2, 0.85),
  chrome: mat(0xd0d0d0, 0.05, 0.95),
  glass: new THREE.MeshPhysicalMaterial({
    color: 0xc0dde8,
    roughness: 0,
    transparent: true,
    opacity: 0.15,
    transmission: 0.9,
    side: THREE.DoubleSide
  }),
  glassTint: new THREE.MeshPhysicalMaterial({
    color: 0x9ab8c0,
    roughness: 0.02,
    transparent: true,
    opacity: 0.22,
    transmission: 0.88,
    side: THREE.DoubleSide
  }),
  chalkboard: mat(0x0f1a12, 0.95),
  black: mat(0x080606, 0.4, 0.1),
  plastic: mat(0x1a1a18, 0.6, 0.05),
  grassGreen: new THREE.MeshStandardMaterial({
    map: grassTexture,
    roughness: 0.9,
    metalness: 0,
    color: 0x5a8040
  }),
  concrete: new THREE.MeshStandardMaterial({
    map: concreteTexture,
    roughness: 0.85,
    metalness: 0,
    color: 0x888888
  }),
};

// ── GEOMETRY HELPERS ──────────────────────────────────────────────────────────
const GRP = () => new THREE.Group();

function B(w, h, d, m) {
  const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
  o.castShadow = true;
  o.receiveShadow = true;
  return o;
}

function C(rt, rb, h, seg, m) {
  const o = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), m);
  o.castShadow = true;
  o.receiveShadow = true;
  return o;
}

function S(r, m, seg = 16) {
  const o = new THREE.Mesh(new THREE.SphereGeometry(r, seg, seg), m);
  o.castShadow = true;
  return o;
}

function place(o, x, y, z, rx = 0, ry = 0, rz = 0) {
  o.position.set(x, y, z);
  o.rotation.set(rx, ry, rz);
  return o;
}

// ══════════════════════════════════════════════════════════════════════════════
//  ROOM - EXPANDED (20W × 16D × 3.6H)
// ══════════════════════════════════════════════════════════════════════════════
const RW = 20, RD = 16, RH = 3.6;

// ── FLOOR ────────────────────────────────────────────────────────────────────
const floorBase = B(RW, 0.12, RD, M.concrete);
place(floorBase, 0, -0.06, 0);
scene.add(floorBase);

// ── WALLS ─────────────────────────────────────────────────────────────────────
const backWall = B(RW, RH, 0.18, M.wallMain);
place(backWall, 0, RH / 2, -RD / 2);
scene.add(backWall);

const leftWall = B(0.18, RH, RD, M.wallMain);
place(leftWall, -RW / 2, RH / 2, 0);
scene.add(leftWall);

const rightWall = B(0.18, RH, RD, M.wallLight);
place(rightWall, RW / 2, RH / 2, 0);
scene.add(rightWall);

// Front wall with large glass opening
const frontWallL = B(5, RH, 0.18, M.wallMain);
place(frontWallL, -7.5, RH / 2, RD / 2);
scene.add(frontWallL);

const frontWallR = B(5, RH, 0.18, M.wallMain);
place(frontWallR, 7.5, RH / 2, RD / 2);
scene.add(frontWallR);

const frontHeader = B(10, 0.6, 0.18, M.wallMain);
place(frontHeader, 0, RH - 0.3, RD / 2);
scene.add(frontHeader);

// Left wall wood planks
// for (let i = 0; i < 20; i++) {
//   const pl = B(0.02, RH * 0.6, 0.95, mat(0x3a2c1e + (i * 0x050200 & 0xffffff), 0.7));
//   pl.position.set(-RW / 2 + 0.12, RH * 0.3, -7 + i * 0.7);
//   scene.add(pl);
// }

// ── CEILING ───────────────────────────────────────────────────────────────────
const ceil = B(RW + 0.4, 0.16, RD + 0.4, M.ceilDark);
place(ceil, 0, RH + 0.08, 0);
scene.add(ceil);

// Ceiling beams
for (let i = 0; i < 6; i++) {
  const beam = B(RW, 0.04, 0.9, mat(0x141008, 0.95));
  beam.position.set(0, RH - 0.01, -6 + i * 2.4);
  scene.add(beam);
}

// ── SKIRTINGS ─────────────────────────────────────────────────────────────────
[
  [RW, 0.12, 0.04, [0, 0.06, -RD / 2 + 0.11]],
  [0.04, 0.12, RD, [-RW / 2 + 0.11, 0.06, 0]],
  [0.04, 0.12, RD, [RW / 2 - 0.11, 0.06, 0]],
].forEach(([w, h, d, pos]) => {
  const s = B(w, h, d, M.trim);
  place(s, ...pos);
  scene.add(s);
});

// ══════════════════════════════════════════════════════════════════════════════
//  GLASS FACADE & DOOR
// ══════════════════════════════════════════════════════════════════════════════
const gp1 = B(4, 3.0, 0.05, M.glass);
place(gp1, -2.5, 1.65, RD / 2);
scene.add(gp1);

const gp2 = B(4, 3.0, 0.05, M.glass);
place(gp2, 2.5, 1.65, RD / 2);
scene.add(gp2);

const transom = B(10, 0.78, 0.05, M.glassTint);
place(transom, 0, 3.25, RD / 2);
scene.add(transom);

// Steel frame
[0.22, 3.08, 3.65].forEach(y => {
  const h = B(10.3, 0.06, 0.08, M.steelDark);
  h.position.set(0, y, RD / 2);
  scene.add(h);
});

[-5.0, -0.5, 0.5, 5.0].forEach(x => {
  const v = B(0.06, 3.5, 0.08, M.steelDark);
  v.position.set(x, 1.8, RD / 2);
  scene.add(v);
});

// Door
const dfL = B(0.1, 3.0, 0.12, M.trim);
place(dfL, -0.85, 1.65, RD / 2);
scene.add(dfL);

const dfR = B(0.1, 3.0, 0.12, M.trim);
place(dfR, 0.85, 1.65, RD / 2);
scene.add(dfR);

const dfT = B(1.72, 0.1, 0.12, M.trim);
place(dfT, 0, 3.12, RD / 2);
scene.add(dfT);

const dg1 = B(0.74, 2.88, 0.04, M.glass);
place(dg1, -0.45, 1.62, RD / 2);
scene.add(dg1);

const dg2 = B(0.74, 2.88, 0.04, M.glass);
place(dg2, 0.45, 1.62, RD / 2);
scene.add(dg2);

// Door handles
[-0.15, 0.15].forEach(x => {
  const bar = C(0.018, 0.018, 0.42, 8, M.steelBrush);
  bar.rotation.x = Math.PI / 2;
  bar.position.set(x, 1.25, RD / 2 + 0.06);
  scene.add(bar);
});

// Exterior signage
const signBg = B(4.0, 0.6, 0.1, mat(0x1a1208, 0.4, 0.1));
signBg.position.set(0, RH + 0.4, RD / 2 + 0.06);
scene.add(signBg);

const signText = B(3.2, 0.32, 0.02, mat(0xd4a860, 0.2, 0.3, {
  emissive: 0xc8902a,
  emissiveIntensity: 0.6
}));
signText.position.set(0, RH + 0.4, RD / 2 + 0.12);
scene.add(signText);

// ══════════════════════════════════════════════════════════════════════════════
//  BACK BAR & SHELVING
// ══════════════════════════════════════════════════════════════════════════════
const bbCounter = B(12, 0.92, 0.72, M.shelfDark);
place(bbCounter, 0, 0.46, -7.8);
scene.add(bbCounter);

const bbTop = B(12.2, 0.052, 0.76, mat(0x252018, 0.2, 0.15));
place(bbTop, 0, 0.95, -7.8);
scene.add(bbTop);

const shelfUnit = B(12.4, 2.9, 0.32, M.shelfDark);
place(shelfUnit, 0, 2.25, -7.92);
scene.add(shelfUnit);

const shelfMat2 = mat(0x5a3e28, 0.5, 0.02);
[1.1, 1.7, 2.3, 2.85].forEach(y => {
  const s = B(12, 0.045, 0.28, shelfMat2);
  s.position.set(0, y, -7.8);
  scene.add(s);
});

[-4, -1.5, 1.5, 4].forEach(x => {
  const d = B(0.04, 2.7, 0.3, M.shelfDark);
  d.position.set(x, 2.25, -7.86);
  scene.add(d);
});

// Bottles, mugs, jars
const bCols = [0x2a4020, 0x5a2010, 0x3a2a50, 0x204030, 0x502010];
for (let i = 0; i < 30; i++) {
  const x = -5 + i * 0.35;
  if (Math.abs(x) > 5.8) continue;
  const b = C(0.04, 0.05, 0.28 + Math.random() * 0.12, 10, mat(bCols[i % 5], 0.25, 0.1, {
    transparent: true,
    opacity: 0.85
  }));
  b.position.set(x, 1.3, -7.75);
  scene.add(b);
  const cap = C(0.022, 0.022, 0.04, 8, M.steelDark);
  cap.position.set(x, 1.47, -7.75);
  scene.add(cap);
}

for (let i = 0; i < 20; i++) {
  const cup = C(0.055, 0.045, 0.1, 10, mat([0x2a2828, 0xe8e0d4, 0x3a3020, 0xd0c8b8][i % 4], 0.85));
  cup.position.set(-5.5 + i * 0.55, 1.77, -7.75);
  scene.add(cup);
}

for (let i = 0; i < 15; i++) {
  const j = C(0.06, 0.065, 0.14, 10, mat([0x4080a0, 0x80a040, 0xd09030, 0x6040a0][i % 4], 0.1, 0, {
    transparent: true,
    opacity: 0.7
  }));
  j.position.set(-4.5 + i * 0.6, 2.37, -7.75);
  scene.add(j);
  const lid = C(0.065, 0.065, 0.02, 10, M.steelBrush);
  lid.position.set(-4.5 + i * 0.6, 2.45, -7.75);
  scene.add(lid);
}

// ══════════════════════════════════════════════════════════════════════════════
//  CHALKBOARDS (with menu interaction)
// ══════════════════════════════════════════════════════════════════════════════
const cbMain = B(5.5, 2.4, 0.06, M.chalkboard);
place(cbMain, 4, 2.5, -7.89);
cbMain.userData.clickable = true;
cbMain.userData.action = 'openMenu';
cbMain.userData.label = 'Menu Board · Click to view menu';
scene.add(cbMain);
clickables.push(cbMain);

// Add "MENU" text indicator
const menuText = B(2.0, 0.5, 0.01, mat(0xf0e8d4, 0.95, 0, { 
  emissive: 0xd4c8b0, 
  emissiveIntensity: 0.3 
}));
menuText.position.set(4, 3.2, -7.85);
scene.add(menuText);

// Add coffee cup icon above MENU
const cupBody = C(0.15, 0.12, 0.2, 12, mat(0xf0e8d4, 0.95));
cupBody.position.set(4, 2.7, -7.85);
scene.add(cupBody);
const cupHandle = new THREE.Mesh(
  new THREE.TorusGeometry(0.08, 0.02, 8, 12, Math.PI),
  mat(0xf0e8d4, 0.95)
);
cupHandle.rotation.y = -Math.PI / 2;
cupHandle.position.set(4.18, 2.7, -7.85);
scene.add(cupHandle);

const cbFr = mat(0x2a1e10, 0.5, 0.05);
[
  [4, 3.72, -7.87],
  [4, 1.28, -7.87],
  [1.22, 2.5, -7.87],
  [6.78, 2.5, -7.87]
].forEach(([x, y, z], i) => {
  const f = i < 2 ? B(5.7, 0.07, 0.07, cbFr) : B(0.07, 2.55, 0.07, cbFr);
  f.position.set(x, y, z);
  scene.add(f);
});

// Chalk text lines
for (let r = 0; r < 14; r++) {
  const l = B(0.6 + Math.random() * 2.2, 0.025, 0.008, mat(0xccc4b0, 0.98));
  l.position.set(3 + Math.random() * 1.8, 3.4 - r * 0.18, -7.86);
  scene.add(l);
}

const cbSm = B(3.5, 2.0, 0.06, M.chalkboard);
place(cbSm, -5, 2.6, -7.89);
cbSm.userData.clickable = true;
cbSm.userData.action = 'openMenu';
cbSm.userData.label = 'Menu Board · Click to view menu';
scene.add(cbSm);
clickables.push(cbSm);

[
  [-5, 3.62, -7.87],
  [-5, 1.58, -7.87],
  [-3.22, 2.6, -7.87],
  [-6.78, 2.6, -7.87]
].forEach(([x, y, z], i) => {
  const f = i < 2 ? B(3.6, 0.06, 0.06, cbFr) : B(0.06, 2.05, 0.06, cbFr);
  f.position.set(x, y, z);
  scene.add(f);
});

for (let i = 0; i < 10; i++) {
  const l = B(0.5 + Math.random() * 1.2, 0.02, 0.008, mat(0xccc4b0, 0.98));
  l.position.set(-5.8 + Math.random() * 1.2, 3.3 - i * 0.18, -7.86);
  scene.add(l);
}

// ══════════════════════════════════════════════════════════════════════════════
//  PLANTS
// ══════════════════════════════════════════════════════════════════════════════
function plant(x, z, sc = 1) {
  const pot = C(0.16 * sc, 0.13 * sc, 0.28 * sc, 10, mat(0x2a1e14, 0.8));
  pot.position.set(x, 0.14 * sc, z);
  scene.add(pot);
  const soil = C(0.14 * sc, 0.14 * sc, 0.03, 10, mat(0x1e1410, 0.9));
  soil.position.set(x, 0.3 * sc, z);
  scene.add(soil);
  const lCols = [0x1e4a18, 0x2a5a20, 0x163810];
  for (let i = 0; i < 8 + Math.floor(sc * 4); i++) {
    const l = S((0.08 + Math.random() * 0.06) * sc, mat(lCols[i % 3], 0.85), 8);
    l.position.set(
      x + (Math.random() - 0.5) * 0.22 * sc,
      0.36 * sc + i * 0.1 * sc + Math.random() * 0.06,
      z + (Math.random() - 0.5) * 0.22 * sc
    );
    scene.add(l);
  }
}

plant(-9, -7.5, 1.4);
plant(9, -7.5, 1.3);
plant(-9, 7, 1.2);
plant(9, 7, 1.3);
plant(-8.5, 0, 1.1);
plant(8.5, 0, 1.0);

// ══════════════════════════════════════════════════════════════════════════════
//  OUTDOOR AREA (Entrance side)
// ══════════════════════════════════════════════════════════════════════════════

// Grass ground - entrance side
const grassBase = B(40, 0.05, 30, M.grassGreen);
place(grassBase, 0, -0.025, 23);
scene.add(grassBase);

// Outdoor deck - entrance side
const deckFloor = B(16, 0.15, 12, mat(0x6a4c30, 0.65));
place(deckFloor, 0, -0.055, 14);
scene.add(deckFloor);

// Deck planks
for (let i = -8; i <= 8; i++) {
  const plank = B(0.15, 0.02, 12, mat(0x5a3820, 0.7));
  plank.position.set(i, 0.08, 14);
  scene.add(plank);
}

// Glass roof structure - entrance side
const roofFrame = GRP();
// Posts
[-7, -2.5, 2.5, 7].forEach(x => {
  const post = B(0.12, 2.8, 0.12, M.steelDark);
  post.position.set(x, 1.4, 20);
  roofFrame.add(post);
  const post2 = B(0.12, 2.8, 0.12, M.steelDark);
  post2.position.set(x, 1.4, 8);
  roofFrame.add(post2);
});

// Horizontal beams
[20, 14, 8].forEach(z => {
  const beam = B(16, 0.1, 0.15, M.steelDark);
  beam.position.set(0, 2.85, z);
  roofFrame.add(beam);
});

// Cross beams
[-7, -2.5, 2.5, 7].forEach(x => {
  const beam = B(0.15, 0.1, 12, M.steelDark);
  beam.position.set(x, 2.85, 14);
  roofFrame.add(beam);
});

// Glass roof panels
for (let x = -6; x <= 6; x += 4) {
  for (let z = 9; z <= 19; z += 5) {
    const panel = B(3.8, 0.02, 4.8, new THREE.MeshPhysicalMaterial({
      color: 0x808080,
      roughness: 0.1,
      transparent: true,
      opacity: 0.5,
      transmission: 0.6,
      side: THREE.DoubleSide
    }));
    panel.position.set(x, 2.9, z);
    roofFrame.add(panel);
  }
}

roofFrame.traverse(c => {
  c.castShadow = true;
  c.receiveShadow = true;
});
scene.add(roofFrame);

// ══════════════════════════════════════════════════════════════════════════════
//  ANIMATED PENDANT LAMPS (with on/off)
// ══════════════════════════════════════════════════════════════════════════════
const lamps = [];

function addPendant(x, z, col = 0xffd890, intensity = 3.5) {
  const lampGroup = GRP();
  lampGroup.userData.lightOn = true;
  
  const cordLen = RH - 1.7;
  const cord = C(0.008, 0.008, cordLen, 4, mat(0x0a0808, 0.9));
  cord.position.set(0, RH - cordLen / 2 - 1.7, 0);
  lampGroup.add(cord);
  
  const shadeGeo = new THREE.ConeGeometry(0.22, 0.28, 16);
  const shade = new THREE.Mesh(shadeGeo, mat(0xe8e0d4, 0.7));
  shade.position.set(0, 0.12, 0);
  shade.castShadow = true;
  lampGroup.add(shade);
  
  const shadeI = new THREE.Mesh(shadeGeo, mat(0x1a1510, 0.9, 0, { side: THREE.BackSide }));
  shadeI.position.copy(shade.position);
  lampGroup.add(shadeI);
  
  const can = C(0.065, 0.065, 0.04, 12, M.steelDark);
  can.position.set(0, RH - 1.72, 0);
  lampGroup.add(can);
  
  const bulb = S(0.055, mat(0xfffde0, 0.1, 0, {
    emissive: 0xffee80,
    emissiveIntensity: 2.5
  }), 8);
  bulb.position.set(0, 0, 0);
  bulb.userData.isBulb = true;
  lampGroup.add(bulb);
  
  const pl = new THREE.PointLight(col, intensity, 6);
  pl.position.set(0, 0.02, 0);
  pl.castShadow = true;
  pl.shadow.mapSize.set(512, 512);
  pl.shadow.radius = 6;
  pl.shadow.bias = -0.002;
  lampGroup.add(pl);
  
  lampGroup.position.set(x, 1.7, z);
  lampGroup.userData.light = pl;
  lampGroup.userData.bulb = bulb;
  lampGroup.userData.baseIntensity = intensity;
  
  scene.add(lampGroup);
  lamps.push(lampGroup);
  return lampGroup;
}

// Interior lamps
addPendant(-6, -3, 0xffcc70, 3.5);
addPendant(-6, 2, 0xffcc70, 3.2);
addPendant(0, -2, 0xffd480, 4.5);
addPendant(0, 3, 0xffd480, 4.2);
addPendant(6, -3, 0xffe090, 3.8);
addPendant(6, 2, 0xffe090, 3.5);

// ══════════════════════════════════════════════════════════════════════════════
//  INTERACTIVE STREET LAMPS (click to toggle)
// ══════════════════════════════════════════════════════════════════════════════
const streetLamps = [];

function addStreetLamp(x, z) {
  const lampGroup = GRP();
  lampGroup.userData.lightOn = true;
  lampGroup.userData.clickable = true;
  lampGroup.userData.action = 'toggleStreetLamp';
  lampGroup.userData.label = 'Street Lamp · Click to toggle';
  
  // Pole
  const pole = C(0.08, 0.08, 3.5, 12, M.steelDark);
  pole.position.set(0, 1.75, 0);
  lampGroup.add(pole);
  
  // Base
  const base = C(0.15, 0.12, 0.15, 12, M.steelDark);
  base.position.set(0, 0.075, 0);
  lampGroup.add(base);
  
  // Lamp arm
  const arm = C(0.05, 0.05, 0.8, 8, M.steelDark);
  arm.rotation.z = Math.PI / 2;
  arm.position.set(0.4, 3.3, 0);
  lampGroup.add(arm);
  
  // Lamp head housing
  const headTop = C(0.25, 0.25, 0.3, 12, mat(0x1a1a1a, 0.4, 0.2));
  headTop.position.set(0.8, 3.3, 0);
  lampGroup.add(headTop);
  
  // Lamp glass (glowing part)
  const glass = C(0.22, 0.22, 0.25, 12, new THREE.MeshPhysicalMaterial({
    color: 0xfff8e0,
    roughness: 0.1,
    transparent: true,
    opacity: 0.4,
    emissive: 0xffee80,
    emissiveIntensity: 1.5
  }));
  glass.position.set(0.8, 3.15, 0);
  lampGroup.add(glass);
  
  // Point light
  const light = new THREE.PointLight(0xffd870, 4.5, 12);
  light.position.set(0.8, 3.15, 0);
  light.castShadow = true;
  light.shadow.mapSize.set(512, 512);
  light.shadow.bias = -0.001;
  lampGroup.add(light);
  
  lampGroup.position.set(x, 0, z);
  lampGroup.userData.light = light;
  lampGroup.userData.glass = glass;
  lampGroup.userData.baseIntensity = 4.5;
  
  lampGroup.traverse(c => {
    c.castShadow = true;
    c.receiveShadow = true;
  });
  
  scene.add(lampGroup);
  streetLamps.push(lampGroup);
  clickables.push(lampGroup);
  return lampGroup;
}

// Add two street lamps outside entrance
addStreetLamp(-5, 10);
addStreetLamp(5, 10);

// ══════════════════════════════════════════════════════════════════════════════
//  DAY/NIGHT LIGHTING
// ══════════════════════════════════════════════════════════════════════════════

// Ambient lights
const dayAmbient = new THREE.AmbientLight(0x3a2a14, 0.4);
scene.add(dayAmbient);

const nightAmbient = new THREE.AmbientLight(0x1a1a28, 0.15);
nightAmbient.intensity = 0;
scene.add(nightAmbient);

const dayHemi = new THREE.HemisphereLight(0x4a3a24, 0x0a0604, 0.3);
scene.add(dayHemi);

const nightHemi = new THREE.HemisphereLight(0x1a1a30, 0x080810, 0.2);
nightHemi.intensity = 0;
scene.add(nightHemi);

// Sun
const sun = new THREE.DirectionalLight(0xfff5e8, 0.6);
sun.position.set(15, 20, 25);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.camera.left = -25;
sun.shadow.camera.right = 25;
sun.shadow.camera.top = 15;
sun.shadow.camera.bottom = -15;
sun.shadow.bias = -0.0005;
scene.add(sun);
scene.add(sun.target);

// Moon
const moon = new THREE.DirectionalLight(0xb0c0e8, 0);
moon.position.set(-15, 20, 20);
moon.castShadow = true;
moon.shadow.mapSize.set(1024, 1024);
moon.shadow.camera.left = -25;
moon.shadow.camera.right = 25;
moon.shadow.camera.top = 15;
moon.shadow.camera.bottom = -15;
moon.shadow.bias = -0.0005;
scene.add(moon);
scene.add(moon.target);

// Street ambient
const streetAmb = new THREE.PointLight(0x8090c0, 1.5, 15);
streetAmb.position.set(0, 3, RD / 2 + 6);
scene.add(streetAmb);

// Sky
function createSky(isDay) {
  const skyGeo = new THREE.SphereGeometry(150, 32, 32);
  const skyMat = new THREE.MeshBasicMaterial({
    color: isDay ? 0x87CEEB : 0x0a0a15,
    side: THREE.BackSide,
    fog: false
  });
  return new THREE.Mesh(skyGeo, skyMat);
}

const daySky = createSky(true);
scene.add(daySky);

const nightSky = createSky(false);
nightSky.visible = false;
scene.add(nightSky);

// Stars
const starsGeo = new THREE.BufferGeometry();
const starPositions = [];
for (let i = 0; i < 2000; i++) {
  const theta = Math.random() * Math.PI * 2;
  const phi = Math.acos(Math.random() * 2 - 1);
  const r = 140;
  starPositions.push(
    r * Math.sin(phi) * Math.cos(theta),
    r * Math.sin(phi) * Math.sin(theta),
    r * Math.cos(phi)
  );
}
starsGeo.setAttribute('position', new THREE.Float32BufferAttribute(starPositions, 3));
const starsMat = new THREE.PointsMaterial({ color: 0xffffff, size: 0.3 });
const stars = new THREE.Points(starsGeo, starsMat);
stars.visible = false;
scene.add(stars);

// Day/Night transition function
window.setTime = function(time) {
  if (time === currentTime || timeTransitioning) return;
  
  document.querySelectorAll('.time-btn').forEach(b => b.classList.remove('active'));
  document.getElementById('b-' + time).classList.add('active');
  
  const targetTime = time;
  currentTime = targetTime;
  timeTransitioning = true;
  transitionProgress = 0;
  
  const transitionInterval = setInterval(() => {
    transitionProgress += 0.015;
    
    if (transitionProgress >= 1) {
      transitionProgress = 1;
      timeTransitioning = false;
      clearInterval(transitionInterval);
    }
    
    const t = transitionProgress;
    const isDay = targetTime === 'day';
    const eased = 1 - Math.pow(1 - t, 3);
    
    // Sky transition
    daySky.visible = true;
    nightSky.visible = true;
    daySky.material.opacity = isDay ? eased : 1 - eased;
    nightSky.material.opacity = isDay ? 1 - eased : eased;
    daySky.material.transparent = true;
    nightSky.material.transparent = true;
    stars.visible = !isDay && eased > 0.3;
    
    // Lighting
    if (isDay) {
      dayAmbient.intensity = 0.4 * eased;
      nightAmbient.intensity = 0.15 * (1 - eased);
      dayHemi.intensity = 0.3 * eased;
      nightHemi.intensity = 0.2 * (1 - eased);
      sun.intensity = 0.6 * eased;
      moon.intensity = 0.25 * (1 - eased);
      streetAmb.intensity = 1.5 * (1 - eased);
      
      // Lamps off during day
      lamps.forEach(lamp => {
        lamp.userData.light.intensity = lamp.userData.baseIntensity * (1 - eased);
        lamp.userData.bulb.material.emissiveIntensity = 2.5 * (1 - eased);
      });
    } else {
      dayAmbient.intensity = 0.4 * (1 - eased);
      nightAmbient.intensity = 0.15 * eased;
      dayHemi.intensity = 0.3 * (1 - eased);
      nightHemi.intensity = 0.2 * eased;
      sun.intensity = 0.6 * (1 - eased);
      moon.intensity = 0.25 * eased;
      streetAmb.intensity = 1.5 * eased;
      
      // Lamps on during night
      lamps.forEach(lamp => {
        lamp.userData.light.intensity = lamp.userData.baseIntensity * eased;
        lamp.userData.bulb.material.emissiveIntensity = 2.5 * eased;
      });
    }
    
    renderer.toneMappingExposure = isDay ? 1.2 : 0.9;
    scene.fog = new THREE.FogExp2(isDay ? 0x0a0806 : 0x050508, isDay ? 0.015 : 0.022);
  }, 16);
};

// Initialize day mode
setTime('day');

// ══════════════════════════════════════════════════════════════════════════════
//  GLB AUTO-LOADER
// ══════════════════════════════════════════════════════════════════════════════
const GLB_CONFIGS = {
  barcount: { path: 'public/models/barcount1.glb', pos: [0, 0, -3], ry: 0, scale: 10.0 },
  tables: { path: 'public/models/tables1.glb', pos: [0, 0, 2], ry: 0, scale: 15.0 },
  trees: { path: 'public/models/trees.glb', pos: [0, 0, 25], ry: 0, scale: 33.0 },
  outdoor_tables: { path: 'public/models/outdoor_tables.glb', pos: [0, 0, 14], ry: 0, scale: 10.0 },
};

const raycaster = new THREE.Raycaster();
const mouse = new THREE.Vector2(-999, -999);
const tooltip = document.getElementById('tooltip');

function loadGLB(name) {
  const cfg = GLB_CONFIGS[name];
  if (!cfg) return;
  
  const loader = new THREE.GLTFLoader();
  loader.load(
    cfg.path,
    (gltf) => {
      const model = gltf.scene;
      
      const bbox = new THREE.Box3().setFromObject(model);
      const size = bbox.getSize(new THREE.Vector3());
      const maxDim = Math.max(size.x, size.y, size.z);
      model.scale.setScalar(cfg.scale / maxDim);
      
      const bbox2 = new THREE.Box3().setFromObject(model);
      const center = bbox2.getCenter(new THREE.Vector3());
      model.position.set(
        cfg.pos[0] - center.x,
        cfg.pos[1] - bbox2.min.y,
        cfg.pos[2] - center.z
      );
      model.rotation.y = cfg.ry;
      
      model.traverse(child => {
        if (!child.isMesh) return;
        child.castShadow = true;
        child.receiveShadow = true;
        if (child.material && child.material.color) {
          const hsl = {};
          child.material.color.getHSL(hsl);
          child.material.color.setHSL(
            0.06 + hsl.h * 0.25,
            Math.min(1, hsl.s + 0.08),
            hsl.l
          );
        }
      });
      
      scene.add(model);
      console.log(`✓ ${name}.glb loaded`);
    },
    undefined,
    (err) => {
      console.warn(`${name}.glb not found at ${cfg.path}`);
    }
  );
}

// Auto-load all models
Object.keys(GLB_CONFIGS).forEach(name => loadGLB(name));

// ══════════════════════════════════════════════════════════════════════════════
//  RAYCASTING & INTERACTIONS
// ══════════════════════════════════════════════════════════════════════════════
function getClickableAncestor(obj) {
  let o = obj;
  while (o) {
    if (o.userData && o.userData.clickable) return o;
    o = o.parent;
  }
  return null;
}

addEventListener('mousemove', e => {
  mouse.x = (e.clientX / innerWidth) * 2 - 1;
  mouse.y = (e.clientY / innerHeight) * -2 + 1;
  tooltip.style.left = (e.clientX + 14) + 'px';
  tooltip.style.top = (e.clientY - 10) + 'px';
});

renderer.domElement.addEventListener('click', e => {
  raycaster.setFromCamera(mouse, camera);
  const hits = raycaster.intersectObjects(scene.children, true);
  if (hits.length) {
    const ancestor = getClickableAncestor(hits[0].object);
    if (ancestor) {
      // Pulse ring
      const ring = document.createElement('div');
      ring.className = 'pulse-ring';
      ring.style.left = e.clientX + 'px';
      ring.style.top = e.clientY + 'px';
      document.body.appendChild(ring);
      setTimeout(() => ring.remove(), 1200);

      if (ancestor.userData.action === 'openMenu') {
        openMenu();
      } else if (ancestor.userData.action === 'toggleStreetLamp') {
        // Toggle street lamp on/off
        ancestor.userData.lightOn = !ancestor.userData.lightOn;
        const targetIntensity = ancestor.userData.lightOn ? ancestor.userData.baseIntensity : 0;
        const targetEmissive = ancestor.userData.lightOn ? 1.5 : 0;
        
        // Smooth transition
        const startIntensity = ancestor.userData.light.intensity;
        const startEmissive = ancestor.userData.glass.material.emissiveIntensity;
        let progress = 0;
        
        const toggleInterval = setInterval(() => {
          progress += 0.05;
          if (progress >= 1) {
            progress = 1;
            clearInterval(toggleInterval);
          }
          const eased = 1 - Math.pow(1 - progress, 2);
          ancestor.userData.light.intensity = startIntensity + (targetIntensity - startIntensity) * eased;
          ancestor.userData.glass.material.emissiveIntensity = startEmissive + (targetEmissive - startEmissive) * eased;
        }, 16);
      }
    }
  }
});

// ══════════════════════════════════════════════════════════════════════════════
//  MENU OVERLAY
// ══════════════════════════════════════════════════════════════════════════════
function openMenu() {
  document.getElementById('menu-overlay').classList.add('open');
}

window.closeMenu = function() {
  document.getElementById('menu-overlay').classList.remove('open');
};

document.getElementById('menu-overlay').addEventListener('click', function(e) {
  if (e.target === this) closeMenu();
});

addEventListener('keydown', e => {
  if (e.key === 'Escape') closeMenu();
});

// ══════════════════════════════════════════════════════════════════════════════
//  ANIMATION LOOP
// ══════════════════════════════════════════════════════════════════════════════
const clock = new THREE.Clock();

function animate() {
  requestAnimationFrame(animate);
  const t = clock.getElapsedTime();
  
  // Camera animation
  if (camAnimating) {
    camAnimT = Math.min(1, camAnimT + 0.02);
    const ease = 1 - Math.pow(1 - camAnimT, 3);
    camera.position.lerpVectors(camFrom.pos, camTarget.pos, ease);
    controls.target.lerpVectors(camFrom.look, camTarget.look, ease);
    controls.update();
    
    if (camAnimT >= 1) {
      camAnimating = false;
      controls.enabled = true;
    }
  } else {
    controls.update();
  }
  
  // Pendant sway
  lamps.forEach(lamp => {
    lamp.rotation.z = Math.sin(t * 0.4 + lamp.position.x * 0.5) * 0.02;
    lamp.rotation.x = Math.cos(t * 0.3 + lamp.position.z * 0.5) * 0.015;
  });
  
  // Light flicker (subtle)
  if (currentTime === 'night') {
    lamps.forEach(lamp => {
      if (lamp.userData.light && lamp.userData.lightOn) {
        const baseInt = lamp.userData.baseIntensity;
        lamp.userData.light.intensity = baseInt + Math.sin(t * 8 + lamp.position.x * 10) * 0.08;
      }
    });
  }
  
  // Hover raycasting for clickable objects
  raycaster.setFromCamera(mouse, camera);
  const hits = raycaster.intersectObjects(scene.children, true);
  let hoveredClickable = null;
  if (hits.length) {
    const ancestor = getClickableAncestor(hits[0].object);
    if (ancestor) hoveredClickable = ancestor;
  }
  
  if (hoveredClickable) {
    tooltip.textContent = hoveredClickable.userData.label || 'Click to interact';
    tooltip.classList.add('show');
    renderer.domElement.style.cursor = 'pointer';
  } else {
    tooltip.classList.remove('show');
    renderer.domElement.style.cursor = '';
  }
  
  renderer.render(scene, camera);
}

// ══════════════════════════════════════════════════════════════════════════════
//  LOADING PROGRESS (simplified for faster start)
// ══════════════════════════════════════════════════════════════════════════════
const loadEl = document.getElementById('loading');
const progEl = document.getElementById('prog');

// Quick loading sequence
let p = 0;
const pI = setInterval(() => {
  p = Math.min(100, p + 25); // Faster increments
  progEl.style.width = p + '%';
  if (p >= 100) {
    clearInterval(pI);
    setTimeout(() => {
      loadEl.style.opacity = '0';
      setTimeout(() => {
        loadEl.style.display = 'none';
        // Show UI elements
        ['title', 'sub', 'controls', 'time-toggle', 'hint'].forEach(id => {
          const el = document.getElementById(id);
          if (el) el.classList.add('show');
        });
      }, 800);
    }, 300);
  }
}, 100); // Faster interval

// Resize
addEventListener('resize', () => {
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
});

animate();