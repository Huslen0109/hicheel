import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

/* ================= ТОХИРГОО ================= */
const params = {
  // Галактик
  galaxyCount: 70000,      // эхний галактикийн цэг
  morphCount: 80000,       // лого болоод, дараа нь арын галактикт нэгдэх цэг
  bgCount: 60000,          // мэндчилгээний ард эргэх хар нүхний дискний цэг
  radius: 8,
  branches: 4,
  spin: -1.02,
  randomness: 0.53,
  randomnessPower: 3.6,
  rotationSpeed: 0.26,
  bgSpeed: 0.22,           // хар нүхний диск эргэх хурд

  // Өнгөний палитр: #00c4fe #0020fe #6622e9 #8201fe #fb00fd
  insideColor: '#fb00fd',
  outsideColor: '#0020fe',
  logoTop: '#00c4fe',
  logoBottom: '#fb00fd',
  fireColors: ['#00c4fe', '#fb00fd', '#0020fe', '#8201fe', '#6622e9'],

  galaxyBrightness: 0.55,
  logoBrightness: 0.3,
  pointSize: 0.07,         // цэгийн хэмжээ
  depthBlur: 1.0,          // ойр, холын цэгүүд бүдгэрэх хэмжээ (кино шиг гүн)

  // Неон гэрэлтэлт
  bloomStrength: 0.65,
  bloomRadius: 0.6,
  bloomThreshold: 0.25,
  fireBrightness: 1.0
};

/* ================= ЦАГИЙН ХУВААРЬ (секунд) ================= */
// Эхний 9 секунд Сүхбаатарын талбайгаас сансар руу нисэнэ, доорх хугацаанууд түүнээс хойш тоологдоно
const INTRO = 9;
const T = {
  logoStart: 2.5,    // галактикаас лого үүснэ
  logoDur: 2.0,
  flyStart: 8.0,     // логоны дундуур нисэж эхэлнэ
  flyEnd: 11.0,
  swirlStart: 9.5,   // логоны цэгүүд эргэлдэж хар нүхэнд шингэнэ
  swirlDur: 3.2,
  textShow: 12.1,    // мэндчилгээ гарч ирнэ
  end: 22.5          // дуусаад дахин эхэлнэ
};
const TOTAL = INTRO + T.end;     // нийт урт

const LOGO_Y = 3.2;               // логоны төвийн өндөр
const LOGO_H = 6.4;               // логоны өндөр
const CAM_END_Z = -5;             // камер нисээд зогсох байрлал
const BG_Z = CAM_END_Z - 30;      // хар нүхний байрлал
const DISK_TILT = 0.22;           // дискний хазайлт (0 бол яг хажуугаас харагдана)
const HOLE_R = 8.5;               // хар нүхний радиус
const DISK_IN = 10.5, DISK_OUT = 34; // дискний дотор, гадна радиус

/* ================= ҮНДСЭН ЗҮЙЛС ================= */
const canvas = document.querySelector('canvas.webgl');
const fadeEl = document.querySelector('.fade');
const greetingEl = document.querySelector('.greeting');
const scene = new THREE.Scene();

const camera = new THREE.PerspectiveCamera(60, window.innerWidth / window.innerHeight, 0.05, 5000);
scene.add(camera);
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));

const composer = new EffectComposer(renderer);
composer.addPass(new RenderPass(scene, camera));
const bloom = new UnrealBloomPass(
  new THREE.Vector2(window.innerWidth, window.innerHeight),
  params.bloomStrength, params.bloomRadius, params.bloomThreshold
);
composer.addPass(bloom);
composer.addPass(new OutputPass());

const smooth = (x) => {
  x = Math.min(Math.max(x, 0), 1);
  return x * x * (3 - 2 * x);
};

/* ================= ЗӨӨЛӨН БӨӨРӨНХИЙ ЦЭГ (shader) ================= */
// Цэг бүр зөөлөн гэрэлт тойрог. Камерын "фокус"-аас хол байх тусам том, бүдэг болно (bokeh).
const shared = {
  uTime: { value: 0 },
  uScale: { value: 1 },
  uFocus: { value: 10 },
  uBlur: { value: params.depthBlur }
};

const vertexShader = /* glsl */ `
  uniform float uTime;
  uniform float uScale;
  uniform float uFocus;
  uniform float uBlur;
  uniform float uSize;
  attribute float aScale;
  attribute float aPhase;
  varying vec3 vColor;
  varying float vAlpha;

  void main() {
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * mv;
    float dist = max(-mv.z, 0.1);
    float blur = clamp(abs(dist - uFocus) / max(uFocus, 1.0), 0.0, 2.0) * uBlur;
    float s = uSize * aScale * (1.0 + blur * 1.6) * uScale / dist;
    gl_PointSize = clamp(s, 1.5, 80.0);                           // хол байсан ч 1.5px-ээс багагүй
    vColor = color * (0.7 + 0.3 * sin(uTime * 2.2 + aPhase));   // гялалзана
    vAlpha = 1.0 / (1.0 + blur * blur * 6.0) * min(1.0, s / 1.5); // жижиг цэг бүдэг болно
  }
`;

const fragmentShader = /* glsl */ `
  uniform float uOpacity;
  varying vec3 vColor;
  varying float vAlpha;

  void main() {
    float d = length(gl_PointCoord - 0.5);
    if (d > 0.5) discard;
    float a = pow(1.0 - d * 2.0, 1.8);      // төв нь тод, зах нь зөөлөн
    gl_FragColor = vec4(vColor * a * vAlpha * uOpacity, 1.0);
  }
`;

function softMaterial(size, opacity = 1) {
  return new THREE.ShaderMaterial({
    uniforms: { ...shared, uSize: { value: size }, uOpacity: { value: opacity } },
    vertexShader,
    fragmentShader,
    vertexColors: true,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending
  });
}

// Цэг бүрт санамсаргүй хэмжээ, гялалзах үе өгнө
function makeGeometry(pos, col, minScale = 0.35, spread = 1.8) {
  const n = pos.length / 3;
  const scale = new Float32Array(n), phase = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    scale[i] = minScale + Math.pow(Math.random(), 3) * spread;  // ихэнх нь жижиг, цөөхөн нь том
    phase[i] = Math.random() * Math.PI * 2;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  geo.setAttribute('aScale', new THREE.BufferAttribute(scale, 1));
  geo.setAttribute('aPhase', new THREE.BufferAttribute(phase, 1));
  return geo;
}

/* ================= АРЫН МАНАНЦАР ================= */
function nebulaTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 512;
  const g = c.getContext('2d');
  g.fillStyle = '#03020a';
  g.fillRect(0, 0, 512, 512);
  const rgba = (hex, a) => {
    const n = parseInt(hex.slice(1), 16);
    return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})`;
  };
  const blobs = [[0.28, 0.3, '#6622e9', 0.16], [0.75, 0.25, '#0020fe', 0.16], [0.72, 0.75, '#fb00fd', 0.1],
                 [0.3, 0.74, '#00c4fe', 0.07], [0.5, 0.5, '#8201fe', 0.08]];
  for (const [x, y, col, a] of blobs) {
    const gr = g.createRadialGradient(x * 512, y * 512, 0, x * 512, y * 512, 270);
    gr.addColorStop(0, rgba(col, a));
    gr.addColorStop(1, rgba(col, 0));
    g.fillStyle = gr;
    g.fillRect(0, 0, 512, 512);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.center.set(0.5, 0.5);
  tex.repeat.set(0.7, 0.7);
  return tex;
}
const nebula = new THREE.Mesh(
  new THREE.PlaneGeometry(1, 1),
  new THREE.MeshBasicMaterial({ map: nebulaTexture(), depthWrite: false, depthTest: false, transparent: true })
);
nebula.position.z = -150;
nebula.renderOrder = -10;
camera.add(nebula);         // камертай хамт хөдөлнө, үргэлж ард харагдана

/* ================= ГАЛАКТИК ================= */
function makeGalaxy(count, brightness) {
  const pos = new Float32Array(count * 3);
  const col = new Float32Array(count * 3);
  const rad = new Float32Array(count);
  const cIn = new THREE.Color(params.insideColor);
  const cOut = new THREE.Color(params.outsideColor);
  const c = new THREE.Color();
  for (let i = 0; i < count; i++) {
    const i3 = i * 3;
    const r = Math.random() * params.radius;
    const branch = ((i % params.branches) / params.branches) * Math.PI * 2;
    const spin = r * params.spin;
    const off = () =>
      Math.pow(Math.random(), params.randomnessPower) * (Math.random() < 0.5 ? 1 : -1) * params.randomness * r;
    pos[i3] = Math.cos(branch + spin) * r + off();
    pos[i3 + 1] = off();
    pos[i3 + 2] = Math.sin(branch + spin) * r + off();
    // төв хэсэг аль хэдийн өтгөн тул тэндхийн цэгүүдийг бүдэг болгоно
    c.copy(cIn).lerp(cOut, r / params.radius).multiplyScalar(brightness * (0.25 + 0.75 * Math.sqrt(r / params.radius)));
    col[i3] = c.r; col[i3 + 1] = c.g; col[i3 + 2] = c.b;
    rad[i] = r;
  }
  return { pos, col, rad };
}

// Хар нүхийг тойрох гэрэлт диск: дотор тал нь тод цэнхэр, гадагшаа нил, ягаан
function makeDisk(count, brightness) {
  const pos = new Float32Array(count * 3);
  const col = new Float32Array(count * 3);
  const c1 = new THREE.Color('#00c4fe'), c2 = new THREE.Color('#6622e9'), c3 = new THREE.Color('#fb00fd');
  const c = new THREE.Color();
  for (let i = 0; i < count; i++) {
    const i3 = i * 3;
    const u = Math.pow(Math.random(), 1.8);                 // дотор тал руу өтгөн
    const r = DISK_IN + (DISK_OUT - DISK_IN) * u;
    const a = Math.random() * Math.PI * 2 + r * 0.12;       // бага зэрэг мушгиа
    const streak = 0.5 + 0.5 * Math.sin(a * 5 + r * 0.9);   // эргэлт харагдах зураасууд
    pos[i3] = Math.cos(a) * r;
    pos[i3 + 1] = (Math.random() + Math.random() + Math.random() - 1.5) * 0.12 * (r / DISK_IN);
    pos[i3 + 2] = Math.sin(a) * r;
    if (u < 0.5) c.copy(c1).lerp(c2, u * 2); else c.copy(c2).lerp(c3, (u - 0.5) * 2);
    c.multiplyScalar(brightness * streak * (0.35 + 0.65 * Math.pow(DISK_IN / r, 1.2)));
    col[i3] = c.r; col[i3 + 1] = c.g; col[i3 + 2] = c.b;
  }
  return { pos, col };
}

// 1) Эхний галактик
const g1 = makeGalaxy(params.galaxyCount, params.galaxyBrightness);
const galaxy = new THREE.Points(makeGeometry(g1.pos, g1.col), softMaterial(params.pointSize));
scene.add(galaxy);

// 2) Лого болох цэгүүд (эхэндээ мөн галактик)
const N = params.morphCount;
const g2 = makeGalaxy(N, params.galaxyBrightness);
const morphGeo = makeGeometry(new Float32Array(g2.pos), new Float32Array(g2.col));
const morph = new THREE.Points(morphGeo, softMaterial(params.pointSize));
scene.add(morph);

// 3) Мэндчилгээний ард: хар нүх ба түүнийг тойрох диск
const g3 = makeDisk(params.bgCount, 1.5);
const bgGalaxy = new THREE.Points(makeGeometry(g3.pos, g3.col, 0.4, 1.4), softMaterial(params.pointSize * 2.2, 0));
bgGalaxy.position.set(0, LOGO_Y, BG_Z);
bgGalaxy.rotation.x = DISK_TILT;
scene.add(bgGalaxy);

// Хар нүх: ард нь байгаа цэгүүдийг далдална
const hole = new THREE.Mesh(
  new THREE.CircleGeometry(HOLE_R, 96),
  new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0, depthWrite: true })
);
hole.position.set(0, LOGO_Y, BG_Z);
hole.renderOrder = -1;
scene.add(hole);

// Хар нүхний эргэн тойрны гэрлийн цагираг ба дээгүүр нь нугарч харагдах дискний дүрс
const RING = 9000;
const ringPos = new Float32Array(RING * 3), ringCol = new Float32Array(RING * 3);
{
  const cA = new THREE.Color('#00c4fe'), cB = new THREE.Color('#8201fe'), c = new THREE.Color();
  for (let i = 0; i < RING; i++) {
    const a = Math.random() * Math.PI * 2;
    let r, f;
    if (i < 3000) {                                        // нимгэн тод цагираг
      r = HOLE_R * (1.03 + (Math.random() - 0.5) * 0.02);
      c.copy(cA).lerp(new THREE.Color('#ffffff'), 0.35);
      f = 1.8;
    } else {                                               // нугарсан дискний дүрс: дээд талд тод
      const k = Math.pow(Math.random(), 1.5);
      r = HOLE_R * (1.1 + 0.4 * k);
      c.copy(cA).lerp(cB, k);
      f = 1.6 * (Math.sin(a) > 0 ? 1 : 0.45) * (0.25 + 0.75 * Math.abs(Math.sin(a))) * (1 - k * 0.6);
    }
    ringPos[i * 3] = Math.cos(a) * r;
    ringPos[i * 3 + 1] = Math.sin(a) * r;
    ringPos[i * 3 + 2] = 0;
    ringCol[i * 3] = c.r * f; ringCol[i * 3 + 1] = c.g * f; ringCol[i * 3 + 2] = c.b * f;
  }
}
const ring = new THREE.Points(makeGeometry(ringPos, ringCol, 0.5, 1.0), softMaterial(params.pointSize * 2, 0));
ring.position.set(0, LOGO_Y, BG_Z + 0.2);
scene.add(ring);

/* ================= HYPERSPACE ЗУРААСУУД ================= */
// Логоны дундуур нисэх үед одод зураас болж сунана
const STREAKS = 700, STREAK_L = 45;
const streakSeed = new Float32Array(STREAKS * 3);
const streakPos = new Float32Array(STREAKS * 6), streakCol = new Float32Array(STREAKS * 6);
const streakBase = new Float32Array(STREAKS * 3);
{
  const pal = params.fireColors.map((h) => new THREE.Color(h));
  for (let i = 0; i < STREAKS; i++) {
    const a = Math.random() * Math.PI * 2, r = 1.2 + Math.pow(Math.random(), 0.7) * 9;
    streakSeed[i * 3] = Math.cos(a) * r;
    streakSeed[i * 3 + 1] = LOGO_Y + Math.sin(a) * r;
    streakSeed[i * 3 + 2] = Math.random() * STREAK_L;
    const cc = pal[i % pal.length].clone().lerp(new THREE.Color('#ffffff'), 0.3);
    streakBase[i * 3] = cc.r; streakBase[i * 3 + 1] = cc.g; streakBase[i * 3 + 2] = cc.b;
  }
}
const streakGeo = new THREE.BufferGeometry();
streakGeo.setAttribute('position', new THREE.BufferAttribute(streakPos, 3));
streakGeo.setAttribute('color', new THREE.BufferAttribute(streakCol, 3));
const streaks = new THREE.LineSegments(streakGeo, new THREE.LineBasicMaterial({
  vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending
}));
streaks.frustumCulled = false;
scene.add(streaks);

function updateStreaks(t) {
  const k = Math.sin(Math.PI * Math.min(Math.max((t - T.flyStart + 0.2) / (T.flyEnd - T.flyStart + 0.6), 0), 1));
  const sp = k * k;                                       // нисэх хурд (дундаа хамгийн их)
  streaks.visible = sp > 0.01;
  if (!streaks.visible) return;
  const camZ = camera.position.z, len = 0.4 + sp * 7;
  for (let i = 0; i < STREAKS; i++) {
    const zRel = -STREAK_L + ((streakSeed[i * 3 + 2] + t * 55) % STREAK_L);   // камер руу ойртоно
    const x = streakSeed[i * 3], y = streakSeed[i * 3 + 1], z = camZ + zRel - 0.5;
    const o = i * 6;
    streakPos[o] = x; streakPos[o + 1] = y; streakPos[o + 2] = z;
    streakPos[o + 3] = x; streakPos[o + 4] = y; streakPos[o + 5] = z - len;
    const f = sp * (1 - Math.abs(zRel) / STREAK_L) * 1.4;
    streakCol[o] = streakBase[i * 3] * f; streakCol[o + 1] = streakBase[i * 3 + 1] * f; streakCol[o + 2] = streakBase[i * 3 + 2] * f;
    streakCol[o + 3] = 0; streakCol[o + 4] = 0; streakCol[o + 5] = 0;
  }
  streakGeo.attributes.position.needsUpdate = true;
  streakGeo.attributes.color.needsUpdate = true;
}

/* ================= ОЛОН ГАЛАКТИК ================= */
// Сансарт гарахад эргэн тойронд өөр олон галактик эргэлдэнэ
function makeMiniGalaxy(count, o) {
  const pos = new Float32Array(count * 3), col = new Float32Array(count * 3);
  const c = new THREE.Color();
  for (let i = 0; i < count; i++) {
    const i3 = i * 3;
    const r = Math.random() * o.radius;
    const branch = ((i % o.branches) / o.branches) * Math.PI * 2;
    const off = () => Math.pow(Math.random(), o.power) * (Math.random() < 0.5 ? 1 : -1) * o.randomness * r;
    pos[i3] = Math.cos(branch + r * o.spin) * r + off();
    pos[i3 + 1] = off() * 0.5;
    pos[i3 + 2] = Math.sin(branch + r * o.spin) * r + off();
    c.copy(o.cIn).lerp(o.cOut, r / o.radius).multiplyScalar(o.brightness * (0.3 + 0.7 * Math.sqrt(r / o.radius)));
    col[i3] = c.r; col[i3 + 1] = c.g; col[i3 + 2] = c.b;
  }
  return { pos, col };
}

const PALETTE = ['#00c4fe', '#0020fe', '#6622e9', '#8201fe', '#fb00fd'].map((h) => new THREE.Color(h));
const galaxies = [];
const spinQ = new THREE.Quaternion(), Y_AXIS = new THREE.Vector3(0, 1, 0);
const galaxySpots = [
  // [x, y, z, радиус] — дээшээ нисэх үед дээр харагдана
  [-90, 140, -60, 18], [110, 220, 40, 24], [20, 320, -140, 30], [-160, 260, 120, 22], [170, 90, -170, 16], [-40, 110, 160, 14],
  [60, 180, 150, 20], [-200, 160, -150, 26], [220, 300, -40, 28],
  // лого, нислэгийн ард
  [-70, 25, -120, 12], [80, -10, -150, 15], [150, 40, -60, 10], [-150, -20, -40, 11],
  [-40, 70, -110, 9], [50, 60, -90, 8], [-120, 50, -170, 14],
  // хар нүхний ард
  [-110, 40, -260, 20], [120, -20, -300, 26], [10, 90, -340, 18], [-200, -60, -230, 16], [210, 70, -240, 14], [40, -90, -280, 12]
];
for (let [x, y, z, radius] of galaxySpots) {
  const cIn = PALETTE[Math.floor(Math.random() * 5)];
  let cOut = PALETTE[Math.floor(Math.random() * 5)];
  if (cOut === cIn) cOut = PALETTE[(PALETTE.indexOf(cIn) + 2) % 5];
  radius *= 1.5;                                          // бүгдийг томруулна
  const g = makeMiniGalaxy(6500, {
    radius, branches: 2 + Math.floor(Math.random() * 4), spin: (Math.random() < 0.5 ? -1 : 1) * (0.8 + Math.random() * 0.8) * (8 / radius),
    randomness: 0.3 + Math.random() * 0.3, power: 3, cIn: cIn.clone().lerp(new THREE.Color('#ffffff'), 0.25), cOut, brightness: 0.85
  });
  const pts = new THREE.Points(makeGeometry(g.pos, g.col, 0.5, 1.5), softMaterial(params.pointSize * (radius / 8) * 1.2));
  pts.material.uniforms.uBlur = { value: 0.2 };           // алсын галактикууд бүдгэрэхгүй
  pts.position.set(x, y, z);
  pts.rotation.set(Math.random() * Math.PI, Math.random() * Math.PI, Math.random() * Math.PI);
  pts.userData.speed = (0.05 + Math.random() * 0.1) * (Math.random() < 0.5 ? -1 : 1);
  pts.userData.base = pts.quaternion.clone();
  scene.add(pts);
  galaxies.push(pts);
}

/* ================= ОДОД ================= */
const STARS = 7000;
const starPos = new Float32Array(STARS * 3), starCol = new Float32Array(STARS * 3);
for (let i = 0; i < STARS; i++) {
  const r = 40 + Math.random() * 60, th = Math.random() * Math.PI * 2, ph = Math.acos(Math.random() * 2 - 1);
  starPos[i * 3] = r * Math.sin(ph) * Math.cos(th);
  starPos[i * 3 + 1] = r * Math.cos(ph);
  starPos[i * 3 + 2] = r * Math.sin(ph) * Math.sin(th);
  const w = 0.3 + Math.pow(Math.random(), 3) * 0.9;                // ихэнх нь бүдэг, цөөхөн нь тод
  starCol[i * 3] = w * 0.85; starCol[i * 3 + 1] = w * 0.9; starCol[i * 3 + 2] = w;
}
const stars = new THREE.Points(makeGeometry(starPos, starCol, 0.5, 1.5), softMaterial(0.35));
scene.add(stars);

/* ================= УЛААНБААТАР: СҮХБААТАРЫН ТАЛБАЙ ================= */
// Бүх барилга гэрэлт цэгээр. 1 нэгж ≈ 10 метр. Хот галактикаас 1500 нэгж доор байрлана.
const CITY_Y = -1500;
const cityP = [], cityC = [], cityS = [];
const PAL = {
  cyan: new THREE.Color('#00c4fe'), blue: new THREE.Color('#0020fe'), violet: new THREE.Color('#6622e9'),
  purple: new THREE.Color('#8201fe'), pink: new THREE.Color('#fb00fd'), white: new THREE.Color('#dff6ff')
};
const dot = (x, y, z, c, k = 1, s = 1) => { cityP.push(x, CITY_Y + y, z); cityC.push(c.r * k, c.g * k, c.b * k); cityS.push(s); };
const line = (x0, y0, z0, x1, y1, z1, step, c, k, s) => {
  const n = Math.max(1, Math.round(Math.hypot(x1 - x0, y1 - y0, z1 - z0) / step));
  for (let i = 0; i <= n; i++) dot(x0 + (x1 - x0) * i / n, y0 + (y1 - y0) * i / n, z0 + (z1 - z0) * i / n, c, k, s);
};
const boxEdges = (x0, x1, y0, y1, z0, z1, c, k = 0.5, step = 0.025) => {
  for (const y of [y0, y1]) {
    line(x0, y, z0, x1, y, z0, step, c, k); line(x0, y, z1, x1, y, z1, step, c, k);
    line(x0, y, z0, x0, y, z1, step, c, k); line(x1, y, z0, x1, y, z1, step, c, k);
  }
  for (const x of [x0, x1]) for (const z of [z0, z1]) line(x, y0, z, x, y1, z, step, c, k);
};
// Ханын гадаргууг бүдэг цэгээр дүүргэнэ
const fillZ = (x0, x1, y0, y1, z, n, c, k = 0.12) => { for (let i = 0; i < n; i++) dot(x0 + Math.random() * (x1 - x0), y0 + Math.random() * (y1 - y0), z, c, k * (0.6 + Math.random() * 0.8)); };
const fillX = (z0, z1, y0, y1, x, n, c, k = 0.12) => { for (let i = 0; i < n; i++) dot(x, y0 + Math.random() * (y1 - y0), z0 + Math.random() * (z1 - z0), c, k * (0.6 + Math.random() * 0.8)); };
const fillY = (x0, x1, z0, z1, y, n, c, k = 0.12) => { for (let i = 0; i < n; i++) dot(x0 + Math.random() * (x1 - x0), y, z0 + Math.random() * (z1 - z0), c, k * (0.6 + Math.random() * 0.8)); };
const column = (x, z, h, c, k = 0.7) => { for (const [dx, dz] of [[-0.035, 0], [0.035, 0], [0, 0.035], [0, -0.035]]) line(x + dx, 0.12, z + dz, x + dx, h, z + dz, 0.012, c, k); };
// Цонхнууд: нүүрэн тал дээр тор хэлбэрээр, зарим нь асаалттай
const windowsZ = (x0, x1, y0, y1, z, c, prob = 0.65, k = 0.75, dx = 0.32, dy = 0.3) => {
  for (let y = y0 + dy * 0.8; y < y1 - dy * 0.3; y += dy)
    for (let x = x0 + dx * 0.6; x < x1 - dx * 0.3; x += dx) if (Math.random() < prob) dot(x, y, z, c, k * (0.6 + Math.random() * 0.6));
};
const windowsX = (z0, z1, y0, y1, x, c, prob = 0.65, k = 0.75, dz = 0.32, dy = 0.3) => {
  for (let y = y0 + dy * 0.8; y < y1 - dy * 0.3; y += dy)
    for (let z = z0 + dz * 0.6; z < z1 - dz * 0.3; z += dz) if (Math.random() < prob) dot(x, y, z, c, k * (0.6 + Math.random() * 0.6));
};
const winColor = () => { const r = Math.random(); return r < 0.6 ? PAL.white : r < 0.75 ? PAL.cyan : r < 0.87 ? PAL.purple : r < 0.95 ? PAL.pink : PAL.violet; };

// Морь ба морьтон хүний дүрс (хажуу талаас, баруун тийш харсан)
function buildStatue(sx, sz, SC) {
  const S = 260, W = Math.round(1.7 * S), H = Math.round(1.75 * S);
  const cnv = document.createElement('canvas');
  cnv.width = W; cnv.height = H;
  const g = cnv.getContext('2d', { willReadFrequently: true });
  const P = (u, v) => [(u + 0.75) * S, (1.68 - v) * S];
  const shade = (k) => { const c = Math.round(k * 255); g.fillStyle = g.strokeStyle = `rgb(${c},${c},${c})`; };
  const poly = (pts) => { g.beginPath(); pts.forEach(([u, v], i) => (i ? g.lineTo(...P(u, v)) : g.moveTo(...P(u, v)))); g.closePath(); g.fill(); };
  const ellipse = (u, v, ru, rv, rot = 0) => { g.beginPath(); g.ellipse(...P(u, v), ru * S, rv * S, rot, 0, Math.PI * 2); g.fill(); };
  const stroke = (pts, w) => { g.lineWidth = w * S; g.lineCap = g.lineJoin = 'round'; g.beginPath(); pts.forEach(([u, v], i) => (i ? g.lineTo(...P(u, v)) : g.moveTo(...P(u, v)))); g.stroke(); };
  const taper = (pts, w0, w1) => { for (let i = 0; i < pts.length - 1; i++) stroke([pts[i], pts[i + 1]], w0 + (w1 - w0) * (i / (pts.length - 1))); };

  // ---- морь ----
  shade(0.35);                                                     // хөл
  taper([[-0.42, 0.56], [-0.47, 0.32], [-0.4, 0.16], [-0.42, 0.02]], 0.09, 0.045);   // хойд хөл
  taper([[-0.27, 0.56], [-0.21, 0.32], [-0.26, 0.16], [-0.24, 0.02]], 0.09, 0.045);
  taper([[0.27, 0.56], [0.29, 0.3], [0.3, 0.02]], 0.085, 0.045);                     // урд хөл
  taper([[0.37, 0.56], [0.5, 0.38], [0.45, 0.22]], 0.085, 0.045);                     // өргөсөн урд хөл
  for (const [u, v] of [[-0.42, 0.02], [-0.24, 0.02], [0.3, 0.02], [0.45, 0.21]]) ellipse(u, v, 0.035, 0.025);  // туурай
  shade(0.45);
  stroke([[-0.5, 0.72], [-0.6, 0.55], [-0.6, 0.36], [-0.55, 0.24]], 0.07);           // сүүл
  shade(1.0);
  ellipse(-0.02, 0.63, 0.43, 0.15);                                                   // бие
  ellipse(0.31, 0.64, 0.15, 0.15);                                                    // цээж
  ellipse(-0.35, 0.65, 0.16, 0.15);                                                   // ууц
  shade(0.7);
  poly([[0.24, 0.7], [0.43, 0.6], [0.63, 0.97], [0.57, 1.1], [0.45, 1.05], [0.32, 0.86]]);   // хүзүү
  shade(0.6);
  poly([[0.52, 1.07], [0.62, 1.12], [0.86, 0.89], [0.83, 0.82], [0.72, 0.85], [0.56, 0.97]]); // толгой
  poly([[0.55, 1.1], [0.57, 1.21], [0.61, 1.11]]);                                    // чих
  stroke([[0.3, 0.84], [0.42, 0.98], [0.55, 1.12]], 0.05);                            // дэл

  // ---- морьтон хүн (биеийн хэмжээ харьцаатай) ----
  shade(0.6);
  poly([[-0.13, 0.9], [0.15, 0.9], [0.23, 0.66], [0.17, 0.6], [-0.05, 0.6], [-0.16, 0.66]]);   // дээлийн хормой мориныг бүрхэнэ
  shade(0.5);
  taper([[0.04, 0.82], [0.2, 0.7]], 0.085, 0.07);                                    // гуя
  taper([[0.2, 0.7], [0.15, 0.5]], 0.065, 0.05);                                     // шилбэ
  poly([[0.1, 0.52], [0.19, 0.52], [0.23, 0.45], [0.27, 0.48], [0.25, 0.42], [0.1, 0.42]]);  // гутал (хошуу нь дээш)
  stroke([[0.15, 0.46], [0.15, 0.62]], 0.008);                                        // дөрөөний оосор
  shade(0.8);
  poly([[-0.05, 0.86], [0.12, 0.86], [0.15, 0.98], [0.17, 1.12], [0.15, 1.2], [0.09, 1.23],
        [0.0, 1.22], [-0.04, 1.17], [-0.05, 1.05]]);                                  // их бие (бага зэрэг урагш бөхийсөн)
  shade(0.45);
  stroke([[-0.05, 0.9], [0.13, 0.9]], 0.025);                                         // бүс
  shade(0.55);
  poly([[0.045, 1.22], [0.1, 1.22], [0.105, 1.27], [0.05, 1.27]]);                     // хүзүү
  poly([[0.03, 1.28], [0.05, 1.255], [0.1, 1.25], [0.125, 1.27], [0.13, 1.3], [0.145, 1.315],
        [0.13, 1.33], [0.135, 1.36], [0.115, 1.39], [0.07, 1.4], [0.03, 1.38], [0.02, 1.33]]);   // толгой: эрүү, хамар, дух
  shade(0.6);
  poly([[0.0, 1.375], [0.15, 1.375], [0.165, 1.39], [0.135, 1.4], [0.12, 1.44], [0.075, 1.465],
        [0.03, 1.44], [0.015, 1.4], [-0.015, 1.39]]);                                  // малгай, хормой нь дээш эргэсэн
  ellipse(0.075, 1.475, 0.012, 0.014);                                                // малгайн жинс
  shade(0.42);
  taper([[0.13, 1.19], [0.25, 1.3]], 0.06, 0.05);                                     // баруун гарын бугуйвч хүртэл (өргөсөн)
  taper([[0.25, 1.3], [0.37, 1.45]], 0.05, 0.04);
  ellipse(0.385, 1.475, 0.026, 0.032, -0.7);                                          // алга
  for (const [du, dv] of [[0.03, 0.05], [0.045, 0.035], [0.05, 0.015]]) stroke([[0.39, 1.48], [0.39 + du, 1.48 + dv]], 0.012);   // хуруу
  stroke([[0.395, 1.47], [0.42, 1.455]], 0.012);                                      // эрхий хуруу
  taper([[0.12, 1.16], [0.15, 1.0]], 0.055, 0.05);                                    // зүүн гар жолоо барина
  taper([[0.15, 1.0], [0.28, 0.97]], 0.05, 0.04);
  ellipse(0.29, 0.97, 0.025, 0.022);
  stroke([[0.29, 0.97], [0.55, 0.95], [0.82, 0.86]], 0.007);                          // жолоо
  shade(0.35);
  stroke([[-0.06, 0.95], [-0.14, 0.7]], 0.02);                                        // илдний хуй

  // ---- цэг авах ----
  const data = g.getImageData(0, 0, W, H).data;
  const inside = [], edge = [];
  const val = (x, y) => data[(y * W + x) * 4];
  for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) {
    const v = val(x, y);
    if (v < 40) continue;
    inside.push(x, y, v);
    if (val(x - 2 < 0 ? 0 : x - 2, y) < 40 || val(Math.min(W - 1, x + 2), y) < 40 || val(x, Math.max(0, y - 2)) < 40 || val(x, Math.min(H - 1, y + 2)) < 40) edge.push(x, y, v);
  }
  const top = 0.82;                                                                    // тавцангийн өндөр
  const sCol = PAL.cyan.clone().lerp(PAL.white, 0.55);
  const put = (arr, n, k) => {
    for (let i = 0; i < n; i++) {
      const j = Math.floor(Math.random() * (arr.length / 3)) * 3;
      const u = (arr[j] + Math.random()) / S - 0.75, v = 1.68 - (arr[j + 1] + Math.random()) / S;
      const thick = (arr[j + 2] / 255) * 0.17;                                         // саарал -> зузаан
      dot(sx + u * SC, top + v * SC, sz + (Math.random() * 2 - 1) * thick * SC, sCol, k);
    }
  };
  put(inside, 13000, 0.22);
  put(edge, 6000, 0.4);                                                               // хүрээ нь тод

  // тавцан: хоёр давхар
  boxEdges(sx - 0.55, sx + 0.55, 0, 0.22, sz - 0.45, sz + 0.45, PAL.cyan, 0.55, 0.015);
  boxEdges(sx - 0.42, sx + 0.42, 0.22, top, sz - 0.32, sz + 0.32, PAL.cyan, 0.6, 0.015);
  fillZ(sx - 0.42, sx + 0.42, 0.22, top, sz + 0.32, 1400, PAL.blue, 0.2);
  fillZ(sx - 0.55, sx + 0.55, 0, 0.22, sz + 0.45, 600, PAL.blue, 0.2);
  windowsZ(sx - 0.42, sx + 0.42, 0.22, top, sz + 0.32, PAL.violet, 0.5, 0.25, 0.08, 0.08);
}

function buildCity() {
  // --- Талбайн хучилт ба гэрэлт шон ---
  for (let x = -10; x <= 10; x += 0.3) for (let z = -8; z <= 11; z += 0.3) dot(x, 0, z, PAL.violet, 0.2, 0.8);
  fillY(-10, 10, -8, 11, 0.01, 6000, PAL.blue, 0.1);
  for (let x = -10; x <= 10; x += 1.6) { dot(x, 0.55, -8, PAL.cyan, 0.9, 2); dot(x, 0.55, 11, PAL.cyan, 0.9, 2); }
  for (let z = -8; z <= 11; z += 1.6) { dot(-10, 0.55, z, PAL.cyan, 0.9, 2); dot(10, 0.55, z, PAL.cyan, 0.9, 2); }

  // --- Засгийн газрын ордон (хойд тал) ---
  boxEdges(-9, 9, 0, 1.8, -11.5, -9, PAL.cyan, 0.7);
  fillZ(-9, 9, 0, 1.8, -9, 12000, PAL.blue, 0.3);                 // ханын гадаргуу
  fillY(-9, 9, -11.5, -9, 1.8, 5000, PAL.cyan, 0.22);              // дээвэр
  line(-9, 1.65, -8.95, 9, 1.65, -8.95, 0.02, PAL.cyan, 0.5);      // хормой
  windowsZ(-9, -3.2, 0, 1.8, -8.98, PAL.white, 0.85, 0.9, 0.2, 0.2);
  windowsZ(3.2, 9, 0, 1.8, -8.98, PAL.white, 0.85, 0.9, 0.2, 0.2);
  boxEdges(-12.5, -9, 0, 1.3, -12, -9.5, PAL.cyan, 0.6);       // жигүүрүүд
  boxEdges(9, 12.5, 0, 1.3, -12, -9.5, PAL.cyan, 0.6);
  fillZ(-12.5, -9, 0, 1.3, -9.5, 3500, PAL.blue, 0.28);
  fillZ(9, 12.5, 0, 1.3, -9.5, 3500, PAL.blue, 0.28);
  fillY(-12.5, -9, -12, -9.5, 1.3, 1500, PAL.cyan, 0.2);
  fillY(9, 12.5, -12, -9.5, 1.3, 1500, PAL.cyan, 0.2);
  windowsZ(-12.5, -9, 0, 1.3, -9.48, PAL.white, 0.8, 0.85, 0.2, 0.2);
  windowsZ(9, 12.5, 0, 1.3, -9.48, PAL.white, 0.8, 0.85, 0.2, 0.2);
  // голын өндөр хэсэг ба баганат хаалга
  boxEdges(-3.2, 3.2, 0, 2.5, -10.5, -8.2, PAL.cyan, 0.9);
  fillZ(-3.2, 3.2, 0, 2.5, -10.4, 6000, PAL.blue, 0.26);
  fillY(-3.2, 3.2, -10.5, -8.2, 2.5, 2000, PAL.cyan, 0.22);           // баганын ард хана
  fillZ(-3.2, 3.2, 2.3, 2.5, -8.2, 1500, PAL.cyan, 0.35);          // баганы дээрх тууз
  for (let x = -2.9; x <= 2.91; x += 0.527) column(x, -8.2, 2.3, PAL.white, 0.7);                         // 12 багана
  line(-3.2, 2.3, -8.2, 3.2, 2.3, -8.2, 0.015, PAL.white, 0.8);
  for (let i = 0; i < 4; i++) line(-3.6 - i * 0.12, 0.05 * i, -7.9 + i * 0.25, 3.6 + i * 0.12, 0.05 * i, -7.9 + i * 0.25, 0.05, PAL.cyan, 0.4); // шат
  // Чингис хааны суугаа хөшөө
  for (let i = 0; i < 2600; i++) {
    const h = Math.random();
    const y = 0.35 + h * 0.9, w = h < 0.55 ? 0.42 : h < 0.85 ? 0.28 : 0.14;
    dot((Math.random() - 0.5) * w * 2, y, -8.0 + (Math.random() - 0.5) * 0.35, PAL.cyan.clone().lerp(PAL.white, 0.5), 0.55, 1);
  }
  boxEdges(-0.6, 0.6, 0, 0.35, -8.3, -7.6, PAL.white, 0.6, 0.02);   // тавцан

  // --- Шинэ жилийн гацуур (талбайн голд) ---
  const tx = -5.5, tz = -1.5, TH = 2.8, TR = 1.0;
  const lights = [PAL.cyan, PAL.pink, PAL.purple, PAL.white, PAL.blue];
  for (let i = 0; i < 13000; i++) {
    const h = Math.pow(Math.random(), 0.75) * TH;
    const r = TR * (1 - h / TH) * (0.85 + Math.random() * 0.15);
    const a = Math.random() * Math.PI * 2;
    const garland = Math.random() < 0.45;                           // мушгиа гирлянд
    const aa = garland ? h * 9 + (i % 2) * Math.PI : a;
    dot(tx + Math.cos(aa) * r, h + 0.1, tz + Math.sin(aa) * r, garland ? PAL.white : lights[i % 5], garland ? 0.28 : 0.32, garland ? 1.0 : 0.9);
  }
  for (let i = 0; i < 320; i++) dot(tx + (Math.random() - 0.5) * 0.18, TH + 0.2 + (Math.random() - 0.5) * 0.18, tz + (Math.random() - 0.5) * 0.18, PAL.white, 0.9, 2.2); // од
  for (let a = 0; a < Math.PI * 2; a += 0.025) dot(tx + Math.cos(a) * 1.3, 0.05, tz + Math.sin(a) * 1.3, PAL.pink, 0.6, 1.4);    // хашаа

  // --- Д.Сүхбаатарын морьт хөшөө (талбайн төвд) ---
  // Хажуу талаас харсан дүрсийг canvas дээр зурж, түүнээс цэг авна. Саарал өнгө нь зузааныг заана.
  buildStatue(0, 2.2, 1.15);

  // --- Улсын дуурийн театр (зүүн тал) ---
  boxEdges(10, 14, 0, 1.6, -7, -1.5, PAL.pink, 0.7);
  fillX(-7, -1.5, 0, 1.6, 10.05, 6000, PAL.purple, 0.26);
  fillY(10, 14, -7, -1.5, 1.6, 3000, PAL.pink, 0.22);
  for (let z = -6.3; z <= -2.2; z += 0.45) column(10, z, 1.3, PAL.white, 0.6);
  line(10, 1.6, -7, 10, 2.15, -4.25, 0.015, PAL.pink, 0.8); line(10, 2.15, -4.25, 10, 1.6, -1.5, 0.015, PAL.pink, 0.8);
  for (let i = 0; i < 900; i++) { const u = Math.random(), w = Math.random() * (1 - Math.abs(u * 2 - 1)); dot(10, 1.6 + w * 0.55, -7 + u * 5.5, PAL.pink, 0.2); }   // гурвалжин оройтой
  windowsX(-7, -1.5, 0, 1.6, 10.02, PAL.white, 0.6, 0.85, 0.2, 0.2);

  // --- Blue Sky цамхаг (далбаат хэлбэр) ---
  const bx = -12.5, bz = -4.5, BH = 10.5;
  const sail = [];
  for (let k = 0; k <= 48; k++) { const a = -Math.PI / 2 + Math.PI * k / 48; sail.push([Math.cos(a) * 1.4, Math.sin(a) * 2.2]); }
  sail.forEach(([u, v], k) => {
    const rot = 0.6, x = bx + u * Math.cos(rot) - v * Math.sin(rot), z = bz + u * Math.sin(rot) + v * Math.cos(rot);
    line(x, 0, z, x + (bx - x) * 0.12, BH * (k % 2 ? 0.96 : 1), z + (bz - z) * 0.12, 0.035, PAL.cyan, 0.45);
  });
  for (let y = 0.25; y < BH; y += 0.25) sail.forEach(([u, v]) => {
    const sh = 1 - 0.12 * (y / BH), rot = 0.6;
    const x = bx + (u * Math.cos(rot) - v * Math.sin(rot)) * sh, z = bz + (u * Math.sin(rot) + v * Math.cos(rot)) * sh;
    if (Math.random() < 0.8) dot(x, y, z, PAL.blue.clone().lerp(PAL.cyan, Math.random()), 0.55);
  });

  // --- Хотын барилгууд, гудамжны гэрэл ---
  for (let gx = -120; gx <= 120; gx += 3.4) {
    for (let gz = -120; gz <= 120; gz += 3.4) {
      if (gx > -15 && gx < 16 && gz > -15 && gz < 13) continue;            // талбайн орчим хоосон
      const d = Math.hypot(gx, gz);
      if (d > 125 || Math.random() < 0.15 + d / 400) continue;
      const w = 1.0 + Math.random() * 1.5, dd = 1.0 + Math.random() * 1.5;
      const h = 0.5 + Math.pow(Math.random(), 2.2) * (2 + 9 * Math.exp(-d / 45));
      const x0 = gx + (Math.random() - 0.5) * 0.6, z0 = gz + (Math.random() - 0.5) * 0.6;
      const c = winColor(), prob = 0.25 + Math.random() * 0.35;
      windowsZ(x0, x0 + w, 0, h, z0, c, prob, 0.8, 0.4, 0.34);
      windowsZ(x0, x0 + w, 0, h, z0 + dd, c, prob, 0.8, 0.4, 0.34);
      windowsX(z0, z0 + dd, 0, h, x0, c, prob, 0.8, 0.4, 0.34);
      windowsX(z0, z0 + dd, 0, h, x0 + w, c, prob, 0.8, 0.4, 0.34);
      if (h > 4 && Math.random() < 0.6) dot(x0 + w / 2, h + 0.1, z0 + dd / 2, PAL.pink, 1.2, 1.8);  // оройн улаан гэрэл
    }
  }
  for (let g = -120; g <= 120; g += 6.8) {                                // гудамжны гэрэл
    for (let k = -120; k <= 120; k += 1.2) {
      if (Math.hypot(g, k) > 125) continue;
      if (Math.random() < 0.8) dot(g - 1.7, 0.4, k, PAL.purple, 0.9, 1.5);
      if (Math.random() < 0.8) dot(k, 0.4, g - 1.7, PAL.purple, 0.9, 1.5);
    }
  }

  // --- Хотыг тойрсон уулс (Богд хан, Чингэлтэй...) ---
  for (let a = 0; a < Math.PI * 2; a += 0.0025) {
    const R = 230 + 25 * Math.sin(a * 3.1);
    const hgt = 14 + 10 * Math.sin(a * 5 + 1) + 7 * Math.sin(a * 11 + 2) + 4 * Math.sin(a * 23);
    dot(Math.cos(a) * R, hgt, Math.sin(a) * R, PAL.violet, 0.5, 2.5);
    for (let j = 0; j < 3; j++) { const f = Math.random(); dot(Math.cos(a) * R, hgt * f, Math.sin(a) * R, PAL.blue, 0.12, 2); }
  }
}
buildCity();
const cityGeo = makeGeometry(new Float32Array(cityP), new Float32Array(cityC), 1, 0.4);
cityGeo.setAttribute('aScale', new THREE.BufferAttribute(new Float32Array(cityS), 1));
const city = new THREE.Points(cityGeo, softMaterial(0.06));
scene.add(city);

// Үүлний давхарга
const CLOUDS = 7000;
const cloudPos = new Float32Array(CLOUDS * 3), cloudCol = new Float32Array(CLOUDS * 3);
for (let i = 0; i < CLOUDS; i++) {
  cloudPos[i * 3] = (Math.random() - 0.5) * 500;
  cloudPos[i * 3 + 1] = CITY_Y + 210 + (Math.random() - 0.5) * 20;
  cloudPos[i * 3 + 2] = (Math.random() - 0.5) * 500;
  const w = 0.025 + Math.random() * 0.03;
  cloudCol[i * 3] = w * 0.8; cloudCol[i * 3 + 1] = w * 0.7; cloudCol[i * 3 + 2] = w;
}
const clouds = new THREE.Points(makeGeometry(cloudPos, cloudCol, 5, 8), softMaterial(1.6));
scene.add(clouds);

// Хотын тэнгэрийн туяа: хотыг тойрсон тэнгэрийн хаяа гэрэлтэнэ
const skyCanvas = document.createElement('canvas');
skyCanvas.width = 4; skyCanvas.height = 256;
{
  const g = skyCanvas.getContext('2d');
  const gr = g.createLinearGradient(0, 0, 0, 256);
  gr.addColorStop(0, 'rgba(102,34,233,0)');
  gr.addColorStop(0.5, 'rgba(102,34,233,0)');
  gr.addColorStop(0.82, 'rgba(102,34,233,0.12)');
  gr.addColorStop(0.93, 'rgba(130,1,254,0.2)');
  gr.addColorStop(1, 'rgba(130,1,254,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 4, 256);
}
const skyTex = new THREE.CanvasTexture(skyCanvas);
skyTex.colorSpace = THREE.SRGBColorSpace;
const sky = new THREE.Mesh(
  new THREE.CylinderGeometry(330, 330, 160, 64, 1, true),
  new THREE.MeshBasicMaterial({ map: skyTex, transparent: true, side: THREE.BackSide, depthWrite: false, blending: THREE.AdditiveBlending })
);
sky.position.set(0, CITY_Y + 70, 0);
scene.add(sky);

// Эхний 9 секундийн камер: талбай дээр зогсож байгаад огцом дээшилж, хотыг доороо харж, сансарт гарна
const H0 = 0.23, H1 = 1.6 - CITY_Y;                         // нүдний өндөр -> галактикийн өндөр
function introHeight(t) {
  if (t < 1.5) return 0.17 + 0.06 * smooth(t / 1.5);
  const f = 1 - Math.pow(1 - smooth((t - 1.5) / (INTRO - 1.5)), 2);   // эхэндээ хурдан, сүүлдээ зөөлөн
  return H0 * Math.pow(H1 / H0, f);
}
const introPos = (t, out) => out.set(0, CITY_Y + introHeight(t), 9 + 2 * smooth((t - 1.5) / 6));

const introDir = new THREE.Vector3(), toGalaxy = new THREE.Vector3();
function introCamera(t) {
  const h = introHeight(t);
  introPos(t, camera.position);

  // харах чиглэл: урагш -> доош (хот харагдана) -> дээш (тэнгэр) -> галактик руу
  let phi;
  if (t < 1.5) phi = 0.06;
  else if (t < 4.6) phi = 0.06 + (-0.65 - 0.06) * smooth((t - 2.4) / 2.2);
  else phi = -0.65 + (1.45 + 0.65) * smooth((t - 4.6) / 2.4);
  introDir.set(0, Math.sin(phi), -Math.cos(phi));
  toGalaxy.copy(camera.position).negate().normalize();
  introDir.lerp(toGalaxy, smooth((t - 7.0) / 2.0)).normalize();
  camera.lookAt(camLook.copy(camera.position).add(introDir));

  // фокус ба бүдгэрэлт: хотын гэрэл тод харагдахын тулд бүдгэрэлтийг сулруулна
  shared.uFocus.value = t < 7 ? Math.max(15, h * 1.5) : camera.position.length();
  shared.uBlur.value = params.depthBlur * (0.25 + 0.75 * smooth((t - 7) / 2));
  return h;
}

/* ================= ОДДЫН ДУНДУУР НИСЭХ ================= */
// Үүлнээс гараад галактик хүртэл одод гэрлийн зураас болж хажуугаар өнгөрнө
const WARP = 1200, WARP_L = 70;
const warpSeed = new Float32Array(WARP * 3), warpBase = new Float32Array(WARP * 3);
const warpPos = new Float32Array(WARP * 6), warpCol = new Float32Array(WARP * 6);
{
  const pal = [PAL.white, PAL.white, PAL.cyan, PAL.purple, PAL.pink, PAL.blue];
  for (let i = 0; i < WARP; i++) {
    const a = Math.random() * Math.PI * 2, r = 1.5 + Math.pow(Math.random(), 0.6) * 16;
    warpSeed[i * 3] = Math.cos(a) * r;
    warpSeed[i * 3 + 1] = Math.sin(a) * r;
    warpSeed[i * 3 + 2] = Math.random() * WARP_L;
    const c = pal[i % pal.length];
    warpBase[i * 3] = c.r; warpBase[i * 3 + 1] = c.g; warpBase[i * 3 + 2] = c.b;
  }
}
const warpGeo = new THREE.BufferGeometry();
warpGeo.setAttribute('position', new THREE.BufferAttribute(warpPos, 3));
warpGeo.setAttribute('color', new THREE.BufferAttribute(warpCol, 3));
const warp = new THREE.LineSegments(warpGeo, new THREE.LineBasicMaterial({
  vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending
}));
warp.frustumCulled = false;
scene.add(warp);

const wA = new THREE.Vector3(), wB = new THREE.Vector3(), wAxis = new THREE.Vector3();
const wU = new THREE.Vector3(), wV = new THREE.Vector3();
function updateWarp(t) {
  const phase = (tt) => 70 * Math.log(introHeight(tt) / H0) + 45 * tt;  // мэдрэгдэх зай (үргэлж урагшилна)
  const speed = (phase(t + 0.03) - phase(t)) / 0.03;                    // нэгж / секунд
  const k = smooth((t - 4.4) / 0.6) * (1 - smooth((t - INTRO + 0.7) / 0.5));       // галактикт хүртэл үргэлжилнэ
  warp.visible = k > 0.01;
  if (!warp.visible) return;
  introPos(t, wA); introPos(t + 0.03, wB);
  wAxis.subVectors(wB, wA).normalize();                                 // нисэх чиглэл
  wU.set(1, 0, 0).cross(wAxis).normalize();
  wV.crossVectors(wAxis, wU);
  const len = 1.5 + speed * 0.06;
  const ph = phase(t);
  for (let i = 0; i < WARP; i++) {
    const along = (((warpSeed[i * 3 + 2] - ph) % WARP_L) + WARP_L) % WARP_L;   // урдаас камер руу ойртоно
    const ox = warpSeed[i * 3], oy = warpSeed[i * 3 + 1], o = i * 6;
    const hx = wA.x + wAxis.x * along + wU.x * ox + wV.x * oy;
    const hy = wA.y + wAxis.y * along + wU.y * ox + wV.y * oy;
    const hz = wA.z + wAxis.z * along + wU.z * ox + wV.z * oy;
    warpPos[o] = hx; warpPos[o + 1] = hy; warpPos[o + 2] = hz;
    warpPos[o + 3] = hx + wAxis.x * len; warpPos[o + 4] = hy + wAxis.y * len; warpPos[o + 5] = hz + wAxis.z * len;
    const f = k * (1 - along / WARP_L) * 1.3;
    warpCol[o] = warpBase[i * 3] * f; warpCol[o + 1] = warpBase[i * 3 + 1] * f; warpCol[o + 2] = warpBase[i * 3 + 2] * f;
    warpCol[o + 3] = 0; warpCol[o + 4] = 0; warpCol[o + 5] = 0;
  }
  warpGeo.attributes.position.needsUpdate = true;
  warpGeo.attributes.color.needsUpdate = true;
}

/* ================= ЛОГОНЫ ЦЭГҮҮД ================= */
const start = g2.pos, startCol = g2.col;
const logoPos = new Float32Array(N * 3), logoCol = new Float32Array(N * 3);
const bgLocal = new Float32Array(N * 3), bgCol = new Float32Array(N * 3);   // арын галактик дахь байр
const delay1 = new Float32Array(N), delay2 = new Float32Array(N), push = new Float32Array(N);

function samplePixels(cnv) {
  const data = cnv.getContext('2d').getImageData(0, 0, cnv.width, cnv.height).data;
  const pts = [];
  for (let y = 0; y < cnv.height; y++)
    for (let x = 0; x < cnv.width; x++)
      if (data[(y * cnv.width + x) * 4 + 3] > 128) pts.push(x, y);
  return pts;
}

function buildTargets(logoImg) {
  const cnv = document.createElement('canvas');
  cnv.height = 600;
  cnv.width = Math.round((logoImg.width * 600) / logoImg.height);
  cnv.getContext('2d', { willReadFrequently: true }).drawImage(logoImg, 0, 0, cnv.width, cnv.height);
  const pts = samplePixels(cnv);
  const w = (LOGO_H * cnv.width) / cnv.height;
  const c = new THREE.Color(), cTop = new THREE.Color(params.logoTop), cBot = new THREE.Color(params.logoBottom);
  const g4 = makeDisk(N, 1.5);

  for (let i = 0; i < N; i++) {
    const i3 = i * 3;
    const k = Math.floor(Math.random() * (pts.length / 2)) * 2;
    const u = pts[k] + Math.random(), v = pts[k + 1] + Math.random();
    logoPos[i3] = (u / cnv.width - 0.5) * w;
    logoPos[i3 + 1] = LOGO_Y + (0.5 - v / cnv.height) * LOGO_H;
    logoPos[i3 + 2] = (Math.random() - 0.5) * 0.08;
    c.copy(cTop).lerp(cBot, v / cnv.height).multiplyScalar(params.logoBrightness);
    logoCol[i3] = c.r; logoCol[i3 + 1] = c.g; logoCol[i3 + 2] = c.b;

    bgLocal[i3] = g4.pos[i3];
    bgLocal[i3 + 1] = g4.pos[i3 + 1];
    bgLocal[i3 + 2] = g4.pos[i3 + 2];
    bgCol[i3] = g4.col[i3]; bgCol[i3 + 1] = g4.col[i3 + 1]; bgCol[i3 + 2] = g4.col[i3 + 2];

    delay1[i] = (g2.rad[i] / params.radius) * 1.0 + Math.random() * 0.4;   // төвөөс эхэлнэ
    delay2[i] = Math.random() * 0.6;
    push[i] = 1.5 + Math.random() * 2;
  }
}

/* ================= САЛЮТ ================= */
// Пуужин доороос хөөрч очоод дэлбэрнэ. Оч бүр өөр хугацаанд гялалзсаар унтарна.
const fireTimes = [12.9, 13.5, 14.1, 14.7, 15.3, 15.9, 16.5, 17.1, 17.7, 18.3, 18.9, 19.5, 20.1];
const FB = 800;
const TRAIL = 2;
const RISE = 0.9;
const LIFE = 2.8;
const hash = (n) => { const x = Math.sin(n) * 43758.5453; return x - Math.floor(x); };

const bursts = fireTimes.map((t0, n) => {
  const vel = new Float32Array(FB * 3), base = new Float32Array(FB * 3), life = new Float32Array(FB);
  const cA = new THREE.Color(params.fireColors[n % params.fireColors.length]);
  const cB = new THREE.Color(params.fireColors[(n * 3 + 2) % params.fireColors.length]);
  for (let i = 0; i < FB; i++) {
    const core = i < FB * 0.25;
    const th = Math.random() * Math.PI * 2, ph = Math.acos(Math.random() * 2 - 1);
    const s = core ? 3 + Math.random() * 2.5 : 9 + Math.random() * 3.5;
    vel[i * 3] = s * Math.sin(ph) * Math.cos(th);
    vel[i * 3 + 1] = s * Math.cos(ph);
    vel[i * 3 + 2] = s * Math.sin(ph) * Math.sin(th) * 0.4;
    const cc = core ? cB : cA, k = core ? 0.5 : 1;
    base[i * 3] = cc.r * k; base[i * 3 + 1] = cc.g * k; base[i * 3 + 2] = cc.b * k;
    life[i] = LIFE * (0.55 + 0.45 * Math.random());
  }
  const pts = new THREE.Points(
    makeGeometry(new Float32Array(FB * TRAIL * 3), new Float32Array(FB * TRAIL * 3), 0.6, 1.2),
    softMaterial(0.45)
  );
  pts.visible = false;
  scene.add(pts);
  const rocket = new THREE.Points(makeGeometry(new Float32Array(90), new Float32Array(90), 0.8, 0.4), softMaterial(0.35));
  rocket.visible = false;
  scene.add(rocket);
  return { t0, vel, base, life, pts, rocket, behind: n % 3 === 2, side: n % 2 ? 1 : -1,
           rx: Math.random(), ry: Math.random(), rz: Math.random(), seed: Math.random() * 100 };
});

function updateFireworks(t) {
  const h = 2 * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2);
  for (const b of bursts) {
    const tau = t - b.t0;
    b.rocket.visible = tau > -RISE && tau < 0;
    b.pts.visible = tau >= 0 && tau < LIFE;
    if (!b.rocket.visible && !b.pts.visible) continue;

    const dist = b.behind ? 24 + b.rz * 4 : 16 + b.rz * 6;
    const oz = CAM_END_Z - dist;
    const visH = h * dist, visW = visH * camera.aspect;
    let ox, oy;
    if (b.behind) { ox = (b.rx - 0.5) * visW * 0.25; oy = LOGO_Y + (b.ry - 0.5) * visH * 0.25; }
    else if (camera.aspect >= 1) { ox = b.side * visW * (0.3 + 0.15 * b.rx); oy = LOGO_Y + (b.ry * 2 - 1) * visH * 0.3; }
    else { ox = (b.rx * 2 - 1) * visW * 0.3; oy = LOGO_Y + b.side * visH * (0.32 + 0.1 * b.ry); }

    if (b.rocket.visible) {
      const p = b.rocket.geometry.attributes.position.array, c = b.rocket.geometry.attributes.color.array;
      const y0 = LOGO_Y - visH * 0.6;
      for (let j = 0; j < 30; j++) {
        const k = Math.min(Math.max((tau + RISE - j * 0.012) / RISE, 0), 1);
        const e = 1 - Math.pow(1 - k, 2);
        p[j * 3] = ox + Math.sin(k * 12 + b.seed) * 0.05;
        p[j * 3 + 1] = y0 + (oy - y0) * e;
        p[j * 3 + 2] = oz;
        const f = (1 - j / 30) * 0.8;
        c[j * 3] = f * 0.5; c[j * 3 + 1] = f * 0.85; c[j * 3 + 2] = f;
      }
      b.rocket.geometry.attributes.position.needsUpdate = true;
      b.rocket.geometry.attributes.color.needsUpdate = true;
    }

    if (b.pts.visible) {
      const p = b.pts.geometry.attributes.position.array, c = b.pts.geometry.attributes.color.array;
      const fadeIn = Math.min(1, tau / 0.06);
      const flash = 0.4 * Math.max(0, 1 - tau / 0.1);
      const tick = Math.floor(t * 18);
      for (let k = 0; k < TRAIL; k++) {
        const tt = Math.max(tau - k * 0.05, 0);
        const drag = (1 - Math.exp(-1.6 * tt)) / 1.6;
        const fall = 1.2 * tt * tt;
        const dim = k === 0 ? 1 : 0.35;
        for (let i = 0; i < FB; i++) {
          const i3 = i * 3, o = (k * FB + i) * 3;
          p[o] = ox + b.vel[i3] * drag;
          p[o + 1] = oy + b.vel[i3 + 1] * drag - fall;
          p[o + 2] = oz + b.vel[i3 + 2] * drag;
          const li = b.life[i];
          let f = 0;
          if (tt < li) {
            f = Math.pow(1 - tt / li, 1.2) * params.fireBrightness * fadeIn * dim;
            if (tt > li * 0.45) f *= hash(i * 7.13 + tick + b.seed) > 0.45 ? 1.9 : 0.08;   // гялалзаж унтарна
          }
          c[o] = (b.base[i3] + flash) * f;
          c[o + 1] = (b.base[i3 + 1] + flash) * f;
          c[o + 2] = (b.base[i3 + 2] + flash) * f;
        }
      }
      b.pts.geometry.attributes.position.needsUpdate = true;
      b.pts.geometry.attributes.color.needsUpdate = true;
    }
  }
}

/* ================= КАМЕРЫН ЗАМ ================= */
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const keys = [
  { t: 0, pos: V(0, 1.6, 11), look: V(0, 0, 0), ease: (x) => x },
  { t: T.logoStart, pos: V(0, 2.3, 9.5), look: V(0, 1.4, 0), ease: smooth },
  { t: T.flyStart - 1.9, pos: V(0, LOGO_Y, 13), look: V(0, LOGO_Y, 0), ease: (x) => x },
  { t: T.flyStart, pos: V(0, LOGO_Y, 11.5), look: null, ease: smooth },
  { t: T.flyEnd, pos: V(0, LOGO_Y, CAM_END_Z), look: null, ease: (x) => x },
  { t: T.end, pos: V(0, LOGO_Y, CAM_END_Z - 0.8), look: null, ease: null }
];
const camLook = new THREE.Vector3();
const FORWARD = V(0, 0, -10);
const focusPoint = new THREE.Vector3();

function updateCamera(t) {
  let i = 0;
  while (i < keys.length - 2 && t >= keys[i + 1].t) i++;
  const a = keys[i], b = keys[i + 1];
  const e = a.ease(Math.min(Math.max((t - a.t) / (b.t - a.t), 0), 1));
  camera.position.lerpVectors(a.pos, b.pos, e);
  if (a.look && b.look) camLook.lerpVectors(a.look, b.look, e);
  else camLook.copy(camera.position).add(FORWARD);
  camera.lookAt(camLook);

  // Фокус: эхэндээ галактик, дараа нь лого, эцэст нь арын галактик тод харагдана
  focusPoint.set(0, LOGO_Y * smooth((t - 1) / 2.5), 0);
  let focus = camera.position.distanceTo(focusPoint);
  if (t > T.flyStart) focus = Math.max(3, focus) + (29 - Math.max(3, focus)) * smooth((t - T.flyStart - 1.8) / 2.2);
  shared.uFocus.value = focus;
}

/* ================= ЦЭГҮҮДИЙН ХӨДӨЛГӨӨН ================= */
let stage = '';
function updateMorph(t) {
  const p = morphGeo.attributes.position.array;
  const col = morphGeo.attributes.color.array;

  if (t < T.logoStart) {
    morph.rotation.y = t * params.rotationSpeed;
    if (stage !== 'galaxy') {
      p.set(start); col.set(startCol);
      morphGeo.attributes.position.needsUpdate = true;
      morphGeo.attributes.color.needsUpdate = true;
      stage = 'galaxy';
    }
    return;
  }
  stage = 'moving';
  morph.rotation.y = 0;
  const a0 = T.logoStart * params.rotationSpeed, ca = Math.cos(a0), sa = Math.sin(a0);
  const bgA = t * params.bgSpeed, cb = Math.cos(bgA), sb = Math.sin(bgA);
  const ct = Math.cos(DISK_TILT), st = Math.sin(DISK_TILT);

  for (let i = 0; i < N; i++) {
    const i3 = i * 3;
    const raw = Math.min(Math.max((t - T.swirlStart - delay2[i]) / T.swirlDur, 0), 1);
    if (raw <= 0) {
      // галактик -> лого (дээшээ хөөрч очно)
      const e1 = smooth((t - T.logoStart - delay1[i]) / T.logoDur);
      const sx = start[i3] * ca + start[i3 + 2] * sa;
      const sz = -start[i3] * sa + start[i3 + 2] * ca;
      const sy = start[i3 + 1];
      p[i3] = sx + (logoPos[i3] - sx) * e1;
      p[i3 + 1] = sy + (logoPos[i3 + 1] - sy) * e1 + Math.sin(Math.PI * e1) * 1.5;
      p[i3 + 2] = sz + (logoPos[i3 + 2] - sz) * e1;
      col[i3] = startCol[i3] + (logoCol[i3] - startCol[i3]) * e1;
      col[i3 + 1] = startCol[i3 + 1] + (logoCol[i3 + 1] - startCol[i3 + 1]) * e1;
      col[i3 + 2] = startCol[i3 + 2] + (logoCol[i3 + 2] - startCol[i3 + 2]) * e1;
    } else {
      // лого -> голоосоо нээгдэж хонгил болоод, эргэлдэж хар нүхний дискэнд шингэнэ
      const e2 = smooth(raw), ez = 1 - Math.pow(1 - raw, 3);
      const lx = bgLocal[i3], ly = bgLocal[i3 + 1], lz = bgLocal[i3 + 2];
      const x1 = lx * cb + lz * sb, z1 = -lx * sb + lz * cb;           // дискний эргэлт
      const tx = x1, ty = LOGO_Y + ly * ct - z1 * st, tz = BG_Z + ly * st + z1 * ct;
      const w = Math.sqrt(Math.sin(Math.PI * e2)) * push[i];
      const dx = logoPos[i3], dy = logoPos[i3 + 1] - LOGO_Y;
      const len = Math.hypot(dx, dy) + 0.001;
      p[i3] = logoPos[i3] + (tx - logoPos[i3]) * e2 + (dx / len) * w;
      p[i3 + 1] = logoPos[i3 + 1] + (ty - logoPos[i3 + 1]) * e2 + (dy / len) * w;
      p[i3 + 2] = logoPos[i3 + 2] + (tz - logoPos[i3 + 2]) * ez;
      col[i3] = logoCol[i3] + (bgCol[i3] - logoCol[i3]) * e2;
      col[i3 + 1] = logoCol[i3 + 1] + (bgCol[i3 + 1] - logoCol[i3 + 1]) * e2;
      col[i3 + 2] = logoCol[i3 + 2] + (bgCol[i3 + 2] - logoCol[i3 + 2]) * e2;
    }
  }
  morphGeo.attributes.position.needsUpdate = true;
  morphGeo.attributes.color.needsUpdate = true;
}

/* ================= МЭНДЧИЛГЭЭНИЙ ҮСГИЙГ САЛГАХ ================= */
// "Happy New Year" үсэг бүрийг тусад нь гаргахын тулд <span>-д хийнэ
document.querySelectorAll('[data-split]').forEach((el) => {
  const text = el.textContent;
  el.setAttribute('aria-label', text);
  el.textContent = '';
  [...text].forEach((ch, i) => {
    const s = document.createElement('span');
    s.textContent = ch === ' ' ? ' ' : ch;
    s.style.setProperty('--i', i);
    s.setAttribute('aria-hidden', 'true');
    el.appendChild(s);
  });
});

/* ================= ЦОНХНЫ ХЭМЖЭЭ ================= */
const bufferSize = new THREE.Vector2();
function resize() {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  composer.setSize(window.innerWidth, window.innerHeight);
  composer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.getDrawingBufferSize(bufferSize);
  shared.uScale.value = bufferSize.y * 0.5;
  const h = 2 * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2) * 150 * 1.05;
  nebula.scale.set(h * camera.aspect, h, 1);
}
window.addEventListener('resize', resize);
resize();

/* ================= ЭХЛҮҮЛЭХ ================= */
// Шалгахдаа хаягийн ард ?t=12 гэвэл 12 дахь секундээс, ?t=12&pause гэвэл тэр агшинд зогсоно
// (эхний 9 секунд нь Улаанбаатарын хэсэг)
const query = new URLSearchParams(location.search);
const offset = parseFloat(query.get('t')) || 0;
const paused = query.has('pause');
let startTime = 0;

function tick(now) {
  const t = paused ? offset : ((now - startTime) / 1000 + offset) % TOTAL;
  const ts = t - INTRO;                       // галактикаас эхлэх хугацаа
  shared.uTime.value = now / 1000;

  // --- Улаанбаатараас дээшлэх ---
  let alt = 2000;
  if (ts < 0) alt = introCamera(t);
  else updateCamera(ts);
  if (t < INTRO + 0.5) updateWarp(t); else warp.visible = false;
  const air = smooth((alt - 40) / 700);       // 0: хот, 1: сансар
  city.visible = clouds.visible = ts < 1;
  city.material.uniforms.uSize.value = 0.06 * (1 + alt / 40);   // дээрээс харахад хотын гэрэл тод
  city.material.uniforms.uOpacity.value = 1 - smooth((alt - 900) / 500);
  sky.material.opacity = 1 - air;
  sky.visible = air < 1;
  if (ts >= 0) shared.uBlur.value = params.depthBlur;
  nebula.material.opacity = smooth((alt - 200) / 900);
  stars.position.copy(camera.position);       // одод үргэлж хязгааргүй хол
  stars.material.uniforms.uOpacity.value = 0.6 + 0.4 * air;   // од үргэлж харагдана

  // --- Галактик, лого, хар нүх ---
  galaxy.rotation.y = ts * params.rotationSpeed;
  galaxy.material.uniforms.uOpacity.value = smooth((ts + 2.5) / 2.5) * (1 - smooth((ts - T.swirlStart - 0.4) / 1.2));
  morph.material.uniforms.uOpacity.value = smooth((ts + 2.5) / 2.5);
  bgGalaxy.visible = ts > T.swirlStart;
  bgGalaxy.rotation.y = ts * params.bgSpeed;
  const bgFade = smooth((ts - T.swirlStart - 0.8) / 2.5);
  bgGalaxy.material.uniforms.uOpacity.value = bgFade;
  hole.visible = ring.visible = ts > T.swirlStart;
  hole.material.opacity = bgFade;
  ring.material.uniforms.uOpacity.value = bgFade;
  ring.rotation.z = -ts * 0.05;
  stars.rotation.z = t * 0.02;
  for (const g of galaxies) {                                    // өөр өөрийн тэнхлэгээ тойрон эргэнэ
    spinQ.setFromAxisAngle(Y_AXIS, t * g.userData.speed);
    g.quaternion.copy(g.userData.base).multiply(spinQ);
  }
  nebula.material.map.rotation = t * 0.01;

  updateMorph(ts);
  updateFireworks(ts);
  updateStreaks(ts);
  greetingEl.classList.toggle('show', ts >= T.textShow);
  fadeEl.style.opacity = Math.max(1 - t / 0.8, smooth((t - (TOTAL - 1.2)) / 1.2));

  composer.render();
  requestAnimationFrame(tick);
}

async function init() {
  const img = new Image();
  img.src = 'logo.png';
  await img.decode();
  buildTargets(img);
  startTime = performance.now();
  requestAnimationFrame(tick);
}

init();
