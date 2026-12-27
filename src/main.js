import * as THREE from 'three';

const lobby = document.getElementById('lobby');
const hud = document.getElementById('hud');
const startBtn = document.getElementById('start-btn');
const hpTxt = document.getElementById('hp-txt');
const hpBar = document.getElementById('hp-bar');
const gunName = document.getElementById('gun-name');
const ammoTxt = document.getElementById('ammo-txt');
const killTxt = document.getElementById('kill-txt');
const crosshair = document.getElementById('crosshair');
const msgEl = document.getElementById('msg');
const minimap = document.getElementById('minimap');
const mctx = minimap.getContext('2d');

const customizeBtn = document.getElementById('customize-btn');
const resetHudBtn = document.getElementById('reset-hud-btn');
const doneHudBtn = document.getElementById('done-hud-btn');

const joyBase = document.getElementById('joy-base');
const joyKnob = document.getElementById('joy-knob');
const fireBtn = document.getElementById('fire-btn');
const adsBtn = document.getElementById('ads-btn');
const reloadBtn = document.getElementById('reload-btn');
const nadeBtn = document.getElementById('nade-btn');
const sprintBtn = document.getElementById('sprint-btn');
const crouchBtn = document.getElementById('crouch-btn');

const HUD_KEY = 'ff_fps_hud_v1';
let hudEdit = false, draggingHud = null, dragOffset = { x: 0, y: 0 };

function loadHud() {
  try {
    const saved = JSON.parse(localStorage.getItem(HUD_KEY) || '{}');
    document.querySelectorAll('.hud-el').forEach(el => {
      const pos = saved[el.dataset.hud];
      if (pos) { el.style.left = pos.left; el.style.top = pos.top; el.style.right = 'auto'; el.style.bottom = 'auto'; }
    });
  } catch {}
}
function saveHud() {
  const data = {};
  document.querySelectorAll('.hud-el').forEach(el => {
    const r = el.getBoundingClientRect();
    data[el.dataset.hud] = { left: `${Math.round(r.left)}px`, top: `${Math.round(r.top)}px` };
  });
  localStorage.setItem(HUD_KEY, JSON.stringify(data));
}
customizeBtn.addEventListener('click', () => {
  hudEdit = true; hud.classList.add('editing');
  customizeBtn.classList.add('hidden'); resetHudBtn.classList.remove('hidden'); doneHudBtn.classList.remove('hidden');
});
resetHudBtn.addEventListener('click', () => { localStorage.removeItem(HUD_KEY); location.reload(); });
doneHudBtn.addEventListener('click', () => {
  saveHud(); hudEdit = false; hud.classList.remove('editing');
  customizeBtn.classList.remove('hidden'); resetHudBtn.classList.add('hidden'); doneHudBtn.classList.add('hidden');
});

document.querySelectorAll('.hud-el').forEach(el => {
  el.addEventListener('pointerdown', e => {
    if (!hudEdit) return;
    e.stopPropagation();
    const r = el.getBoundingClientRect();
    draggingHud = el;
    dragOffset = { x: e.clientX - r.left, y: e.clientY - r.top };
    el.style.right = 'auto'; el.style.bottom = 'auto';
  });
});
window.addEventListener('pointermove', e => {
  if (!hudEdit || !draggingHud) return;
  draggingHud.style.left = `${e.clientX - dragOffset.x}px`;
  draggingHud.style.top = `${e.clientY - dragOffset.y}px`;
});
window.addEventListener('pointerup', () => { draggingHud = null; });

let mode = 'zombie', running = false, hp = 100, kills = 0, targetKills = 166;
let yaw = 0, pitch = 0, moveX = 0, moveZ = 0, smoothLookX = 0, smoothLookY = 0;
let firing = false, ads = false, sprinting = false, crouched = false, reloading = false;
let fireCd = 0, nadeCd = 0, spawnCd = 0, lookTouchId = null, lastLookX = 0, lastLookY = 0;
const keys = {};

const weapons = [
  { name: 'M4A1', mag: 30, maxMag: 30, reserve: 90, cd: 0.13, dmg: 28, recoil: 0.014 },
  { name: 'PISTOL', mag: 12, maxMag: 12, reserve: 60, cd: 0.24, dmg: 40, recoil: 0.02 }
];
let gunIdx = 0;

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x182129);
scene.fog = new THREE.FogExp2(0x182129, 0.024);

const camera = new THREE.PerspectiveCamera(72, window.innerWidth / window.innerHeight, 0.1, 140);
camera.rotation.order = 'YXZ';
scene.add(camera);

const renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'low-power' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.35));
renderer.setSize(window.innerWidth, window.innerHeight);
document.body.appendChild(renderer.domElement);

scene.add(new THREE.HemisphereLight(0xb9cde0, 0x26292c, 1.15));
const lamp = new THREE.DirectionalLight(0xffdcb0, 1.25);
lamp.position.set(18, 26, 14);
scene.add(lamp);

function makeTex(base, rib, detail) {
  const c = document.createElement('canvas'); c.width = 256; c.height = 256;
  const x = c.getContext('2d');
  x.fillStyle = base; x.fillRect(0, 0, 256, 256);
  x.fillStyle = rib;
  for (let i = 0; i < 256; i += 32) x.fillRect(i, 0, 10, 256);
  x.fillStyle = detail;
  for (let i = 0; i < 650; i++) x.fillRect(Math.random() * 256, Math.random() * 256, 4, 2);
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
}
const floorTex = makeTex('#464d56', '#3c424a', 'rgba(0,0,0,0.22)'); floorTex.repeat.set(14, 14);
const ground = new THREE.Mesh(new THREE.PlaneGeometry(90, 90), new THREE.MeshStandardMaterial({ map: floorTex, roughness: 0.92 }));
ground.rotation.x = -Math.PI / 2; scene.add(ground);

const colliders = [];
const containers = [
  [-12, -14, 6, 4.5, 12, '#7c2d25', '#581d17'], [13, -12, 6, 4.5, 12, '#274c6e', '#1a344d'],
  [-14, 10, 7, 4.5, 5.5, '#3b4d3f', '#28362b'], [14, 12, 7, 4.5, 5.5, '#6e5632', '#4c3a20'],
  [0, -25, 22, 9, 4.5, '#333a42', '#22272c']
];
for (const [x, z, w, h, d, c1, c2] of containers) {
  const tex = makeTex(c1, c2, 'rgba(255,255,255,0.08)');
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.78, metalness: 0.2 }));
  m.position.set(x, h / 2, z); scene.add(m);
  colliders.push({ x, z, w, d, hw: w / 2 + 0.7, hd: d / 2 + 0.7 });
}
const bagMat = new THREE.MeshStandardMaterial({ color: 0x8b7755, roughness: 0.95 });
[[-5, -7], [6, -6], [-6, 6], [7, 7]].forEach(([x, z]) => {
  const b = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.9, 1.1), bagMat);
  b.position.set(x, 0.45, z); scene.add(b);
  colliders.push({ x, z, w: 2.2, d: 1.1, hw: 1.3, hd: 0.9 });
});

const gunRig = new THREE.Group();
const darkMetal = new THREE.MeshStandardMaterial({ color: 0x20252a, metalness: 0.65, roughness: 0.35 });
const receiver = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.14, 0.52), darkMetal);
const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.55, 8), darkMetal);
barrel.rotation.x = Math.PI / 2; barrel.position.set(0, 0.02, -0.5);
const handguard = new THREE.Mesh(new THREE.BoxGeometry(0.095, 0.1, 0.38), new THREE.MeshStandardMaterial({ color: 0x16191d, roughness: 0.6 }));
handguard.position.set(0, 0.015, -0.36);
const sight = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.09, 0.06), darkMetal);
sight.position.set(0, 0.11, -0.46);
const mag = new THREE.Mesh(new THREE.BoxGeometry(0.065, 0.22, 0.12), darkMetal);
mag.position.set(0, -0.14, -0.12);
const forearm = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.08, 0.45, 8), new THREE.MeshStandardMaterial({ color: 0xc99672, roughness: 0.85 }));
forearm.rotation.x = Math.PI / 2; forearm.position.set(0.06, -0.18, 0.05);
const muzzle = new THREE.Mesh(new THREE.SphereGeometry(0.11, 6, 6), new THREE.MeshBasicMaterial({ color: 0xffb732 }));
muzzle.position.set(0, 0.02, -0.82); muzzle.visible = false;
gunRig.add(receiver, barrel, handguard, sight, mag, forearm, muzzle);
gunRig.position.set(0.28, -0.26, -0.48);
camera.add(gunRig);

const enemies = [], grenades = [], tracers = [];
function msg(t) { msgEl.textContent = t; clearTimeout(msg._t); msg._t = setTimeout(() => (msgEl.textContent = ''), 850); }
function blocked(x, z) { return colliders.some(c => Math.abs(x - c.x) < c.hw && Math.abs(z - c.z) < c.hd); }

function spawnEnemy() {
  if (enemies.length >= 10) return;
  const isDrone = (mode === 'hybrid' && Math.random() < 0.3) || (mode === 'bot' && Math.random() < 0.2);
  const isZombie = mode === 'zombie' || (mode === 'hybrid' && !isDrone);
  const root = new THREE.Group();
  const body = new THREE.Mesh(
    isDrone ? new THREE.OctahedronGeometry(0.65, 0) : new THREE.CapsuleGeometry(0.4, 0.9, 4, 8),
    new THREE.MeshStandardMaterial({ color: isDrone ? 0xd9483b : isZombie ? 0x6f8e56 : 0x3b679e })
  );
  body.position.y = isDrone ? 0 : 0.9; body.userData.isHead = false;
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.3, 8, 8), new THREE.MeshStandardMaterial({ color: isDrone ? 0xffa62b : 0xdcb494 }));
  head.position.y = isDrone ? 0.6 : 1.7; head.userData.isHead = true;
  root.add(body, head);
  const ang = Math.random() * Math.PI * 2, dist = 16 + Math.random() * 14;
  root.position.set(Math.max(-34, Math.min(34, camera.position.x + Math.cos(ang) * dist)), isDrone ? 2.8 : 0, Math.max(-34, Math.min(34, camera.position.z + Math.sin(ang) * dist)));
  body.userData.root = head.userData.root = root;
  scene.add(root);
  enemies.push({ root, parts: [body, head], hp: isDrone ? 55 : 68, speed: isDrone ? 4.2 : 3.2, isDrone });
}

function syncGun() {
  const g = weapons[gunIdx], isPistol = gunIdx === 1;
  barrel.visible = !isPistol; handguard.visible = !isPistol; mag.visible = !isPistol;
  receiver.scale.z = isPistol ? 0.55 : 1;
  gunName.textContent = g.name;
  document.querySelectorAll('.w-slot').forEach((b, i) => b.classList.toggle('active', i === gunIdx));
}

function reload() {
  const g = weapons[gunIdx];
  if (reloading || g.mag === g.maxMag || g.reserve <= 0) return;
  reloading = true; msg('RELOADING...');
  setTimeout(() => { const need = g.maxMag - g.mag, take = Math.min(need, g.reserve); g.mag += take; g.reserve -= take; reloading = false; }, 850);
}

function throwNade() {
  if (nadeCd > 0) return; nadeCd = 3.5;
  const m = new THREE.Mesh(new THREE.SphereGeometry(0.17, 6, 6), new THREE.MeshStandardMaterial({ color: 0x3b5932 }));
  m.position.copy(camera.position);
  const vel = new THREE.Vector3(0, 0, -1).applyEuler(camera.rotation).normalize().multiplyScalar(15).add(new THREE.Vector3(0, 5, 0));
  scene.add(m); grenades.push({ m, vel, life: 1.3 }); msg('GRENADE!');
}

function shoot() {
  const g = weapons[gunIdx];
  if (reloading || fireCd > 0) return;
  if (g.mag <= 0) { reload(); return; }
  g.mag -= 1; fireCd = g.cd;
  gunRig.position.z = -0.34; pitch = Math.min(1.1, pitch + g.recoil);
  muzzle.visible = true; setTimeout(() => (muzzle.visible = false), 50);

  const dir = new THREE.Vector3(0, 0, -1).applyEuler(camera.rotation).normalize();
  const ray = new THREE.Raycaster(camera.position, dir, 0.1, 70);
  const hits = ray.intersectObjects(enemies.flatMap(e => e.parts), false);
  const end = hits.length ? hits[0].point : camera.position.clone().addScaledVector(dir, 36);
  const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints([camera.position.clone().add(new THREE.Vector3(0, -0.15, 0)), end]), new THREE.LineBasicMaterial({ color: 0xffd166 }));
  scene.add(line); tracers.push({ line, life: 0.055 });

  if (hits.length) {
    const obj = hits[0].object, e = enemies.find(x => x.root === obj.userData.root);
    if (e) {
      const hs = Boolean(obj.userData.isHead);
      e.hp -= hs ? g.dmg * 2 : g.dmg;
      crosshair.classList.add('hit'); if (hs) msg('HEADSHOT');
      setTimeout(() => crosshair.classList.remove('hit'), 120);
      if (e.hp <= 0) { scene.remove(e.root); enemies.splice(enemies.indexOf(e), 1); kills = Math.min(targetKills, kills + 1); }
    }
  }
}

document.querySelectorAll('.modes button').forEach(b => b.addEventListener('click', () => {
  document.querySelectorAll('.modes button').forEach(x => x.classList.remove('active'));
  b.classList.add('active'); mode = b.dataset.mode;
}));
document.querySelectorAll('.w-slot').forEach(b => b.addEventListener('click', () => { gunIdx = Number(b.dataset.gun); syncGun(); }));

startBtn.addEventListener('click', () => {
  hp = 100; kills = 0; yaw = 0; pitch = 0; reloading = false; gunIdx = 0;
  weapons[0].mag = 30; weapons[0].reserve = 90; weapons[1].mag = 12; weapons[1].reserve = 60;
  camera.position.set(0, 1.7, 18);
  enemies.forEach(e => scene.remove(e.root)); enemies.length = 0;
  for (let i = 0; i < 6; i++) spawnEnemy();
  syncGun(); loadHud(); running = true;
  lobby.classList.add('hidden'); hud.classList.remove('hidden');
});

fireBtn.addEventListener('pointerdown', e => { if (!hudEdit) { e.stopPropagation(); firing = true; } });
window.addEventListener('pointerup', () => (firing = false));
adsBtn.addEventListener('click', () => { if (hudEdit) return; ads = !ads; camera.fov = ads ? 46 : 72; camera.updateProjectionMatrix(); crosshair.classList.toggle('ads', ads); });
reloadBtn.addEventListener('click', () => { if (!hudEdit) reload(); });
nadeBtn.addEventListener('click', () => { if (!hudEdit) throwNade(); });
sprintBtn.addEventListener('click', () => { if (!hudEdit) { sprinting = !sprinting; sprintBtn.classList.toggle('active', sprinting); } });
crouchBtn.addEventListener('click', () => { if (!hudEdit) { crouched = !crouchBtn.classList.contains('active'); crouchBtn.classList.toggle('active', crouched); } });

function updateJoy(clientX, clientY) {
  const r = joyBase.getBoundingClientRect(), maxR = r.width * 0.42;
  const dx = clientX - (r.left + r.width / 2), dy = clientY - (r.top + r.height / 2);
  const d = Math.hypot(dx, dy) || 1, clamped = Math.min(d, maxR);
  const nx = (dx / d) * clamped, ny = (dy / d) * clamped;
  joyKnob.style.transform = `translate(${nx}px, ${ny}px)`;
  moveX = nx / maxR; moveZ = ny / maxR;
}
joyBase.addEventListener('touchmove', e => { if (hudEdit) return; e.preventDefault(); updateJoy(e.touches[0].clientX, e.touches[0].clientY); }, { passive: false });
joyBase.addEventListener('touchend', () => { moveX = 0; moveZ = 0; joyKnob.style.transform = 'translate(0,0)'; });

renderer.domElement.addEventListener('touchstart', e => {
  for (const t of e.changedTouches) {
    if (t.clientX > window.innerWidth * 0.32 && lookTouchId === null) { lookTouchId = t.identifier; lastLookX = t.clientX; lastLookY = t.clientY; }
  }
}, { passive: true });
renderer.domElement.addEventListener('touchmove', e => {
  for (const t of e.changedTouches) {
    if (t.identifier === lookTouchId) {
      const sens = ads ? 0.0028 : 0.005;
      smoothLookX += (t.clientX - lastLookX) * sens; smoothLookY += (t.clientY - lastLookY) * sens;
      lastLookX = t.clientX; lastLookY = t.clientY;
    }
  }
}, { passive: true });
renderer.domElement.addEventListener('touchend', e => {
  for (const t of e.changedTouches) if (t.identifier === lookTouchId) lookTouchId = null;
});

window.addEventListener('keydown', e => { keys[e.code] = true; if (e.code === 'KeyR') reload(); if (e.code === 'KeyG') throwNade(); });
window.addEventListener('keyup', e => { keys[e.code] = false; });
window.addEventListener('resize', () => { camera.aspect = window.innerWidth / window.innerHeight; camera.updateProjectionMatrix(); renderer.setSize(window.innerWidth, window.innerHeight); });

let prev = performance.now();
function loop(now) {
  const dt = Math.min(0.05, (now - prev) / 1000); prev = now;
  if (running && !hudEdit) {
    yaw -= smoothLookX * 0.65; pitch = Math.max(-1.05, Math.min(1.05, pitch - smoothLookY * 0.65));
    smoothLookX *= 0.35; smoothLookY *= 0.35;

    const kx = (keys['KeyD'] ? 1 : 0) - (keys['KeyA'] ? 1 : 0);
    const kz = (keys['KeyS'] ? 1 : 0) - (keys['KeyW'] ? 1 : 0);
    const mx = Math.max(-1, Math.min(1, moveX + kx)), mz = Math.max(-1, Math.min(1, moveZ + kz));

    camera.rotation.y = yaw; camera.rotation.x = pitch;
    const speed = crouched ? 4.2 : sprinting ? 10.2 : 7.0;
    const fwd = new THREE.Vector3(-Math.sin(yaw), 0, -Math.cos(yaw));
    const right = new THREE.Vector3(Math.cos(yaw), 0, -Math.sin(yaw));
    const next = camera.position.clone().addScaledVector(fwd, -mz * speed * dt).addScaledVector(right, mx * speed * dt);
    next.x = Math.max(-36, Math.min(36, next.x)); next.z = Math.max(-36, Math.min(36, next.z));
    if (!blocked(next.x, next.z)) camera.position.copy(next);

    camera.position.y += ((crouched ? 1.05 : 1.7) - camera.position.y) * 12 * dt;
    gunRig.position.lerp(ads ? new THREE.Vector3(0, -0.15, -0.34) : new THREE.Vector3(0.28, -0.26, -0.48), 14 * dt);

    fireCd = Math.max(0, fireCd - dt); nadeCd = Math.max(0, nadeCd - dt);
    if (firing) shoot();

    spawnCd += dt; if (spawnCd > 1.35) { spawnCd = 0; spawnEnemy(); }

    for (let i = grenades.length - 1; i >= 0; i--) {
      const gr = grenades[i]; gr.life -= dt; gr.vel.y -= 18 * dt; gr.m.position.addScaledVector(gr.vel, dt);
      if (gr.life <= 0 || gr.m.position.y < 0.2) {
        for (let j = enemies.length - 1; j >= 0; j--) {
          if (enemies[j].root.position.distanceTo(gr.m.position) < 7.5) { scene.remove(enemies[j].root); enemies.splice(j, 1); kills = Math.min(targetKills, kills + 1); }
        }
        scene.remove(gr.m); grenades.splice(i, 1);
      }
    }

    for (let i = enemies.length - 1; i >= 0; i--) {
      const e = enemies[i], p = e.root.position, d = p.distanceTo(camera.position);
      const dir = new THREE.Vector3().subVectors(camera.position, p); if (!e.isDrone) dir.y = 0; dir.normalize();
      const nx = p.x + dir.x * e.speed * dt, nz = p.z + dir.z * e.speed * dt;
      if (e.isDrone) p.addScaledVector(dir, e.speed * dt);
      else if (!blocked(nx, nz)) { p.x = nx; p.z = nz; }
      if (d < 1.8) hp = Math.max(0, hp - 15 * dt);
    }

    mctx.clearRect(0, 0, 96, 96);
    mctx.fillStyle = 'rgba(255,255,255,0.22)';
    for (const c of containers) mctx.fillRect(48 + c.x * 1.15 - c.w * 0.55, 48 + c.z * 1.15 - c.d * 0.55, c.w * 1.1, c.d * 1.1);
    const px = 48 + camera.position.x * 1.15, pz = 48 + camera.position.z * 1.15;
    mctx.save(); mctx.translate(px, pz); mctx.rotate(-yaw);
    mctx.fillStyle = '#38bdf8'; mctx.beginPath(); mctx.moveTo(0, -5); mctx.lineTo(4, 4); mctx.lineTo(-4, 4); mctx.closePath(); mctx.fill();
    mctx.restore();
    mctx.fillStyle = '#ff4d4d';
    for (const e of enemies) mctx.fillRect(48 + e.root.position.x * 1.15 - 1.5, 48 + e.root.position.z * 1.15 - 1.5, 3, 3);

    hpTxt.textContent = `${Math.ceil(hp)} / 100`; hpBar.style.width = `${hp}%`;
    ammoTxt.textContent = `${weapons[gunIdx].mag}/${weapons[gunIdx].reserve}`;
    killTxt.textContent = `KILL: ${kills} / ${targetKills}`;
    if (hp <= 0) { running = false; hud.classList.add('hidden'); lobby.classList.remove('hidden'); }
  }

  for (let i = tracers.length - 1; i >= 0; i--) { tracers[i].life -= dt; if (tracers[i].life <= 0) { scene.remove(tracers[i].line); tracers.splice(i, 1); } }
  renderer.render(scene, camera);
  requestAnimationFrame(loop);
}
requestAnimationFrame(loop);
