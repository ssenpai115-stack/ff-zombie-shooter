import * as THREE from 'three';

const lobby = document.getElementById('lobby');
const hud = document.getElementById('hud');
const startBtn = document.getElementById('start-btn');
const hpTxt = document.getElementById('hp-txt');
const ammoTxt = document.getElementById('ammo-txt');
const killTxt = document.getElementById('kill-txt');
const msgEl = document.getElementById('msg');
const crosshair = document.getElementById('crosshair');
const minimap = document.getElementById('minimap');
const mctx = minimap.getContext('2d');

const joystick = document.getElementById('joystick');
const fireBtn = document.getElementById('fire-btn');
const adsBtn = document.getElementById('ads-btn');
const reloadBtn = document.getElementById('reload-btn');
const swapBtn = document.getElementById('swap-btn');
const nadeBtn = document.getElementById('nade-btn');

let mode = 'zombie', running = false, hp = 100, kills = 0, targetKills = 166;
let yaw = 0, pitch = 0, moveX = 0, moveZ = 0, firing = false, ads = false, reloading = false;
let fireCd = 0, nadeCd = 0, spawnCd = 0, lookTouchId = null, lastLookX = 0, lastLookY = 0;
const keys = {};

const weapons = [
  { name: 'RIFLE', mag: 30, maxMag: 30, reserve: 90, cd: 0.14, dmg: 26, len: 1.05, color: 0x3b4d5e },
  { name: 'PISTOL', mag: 12, maxMag: 12, reserve: 60, cd: 0.25, dmg: 38, len: 0.55, color: 0x222629 }
];
let gunIdx = 0;

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x16202a);
scene.fog = new THREE.FogExp2(0x16202a, 0.025);

const camera = new THREE.PerspectiveCamera(70, window.innerWidth / window.innerHeight, 0.1, 120);
camera.rotation.order = 'YXZ';
scene.add(camera);

const renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'low-power' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.35));
renderer.setSize(window.innerWidth, window.innerHeight);
document.body.appendChild(renderer.domElement);

scene.add(new THREE.HemisphereLight(0xcfe4ff, 0x2b2f33, 1.1));
const sun = new THREE.DirectionalLight(0xffe6c7, 1.1);
sun.position.set(16, 26, 12);
scene.add(sun);

const floor = new THREE.Mesh(new THREE.PlaneGeometry(80, 80), new THREE.MeshStandardMaterial({ color: 0x4d545c, roughness: 0.9 }));
floor.rotation.x = -Math.PI / 2;
scene.add(floor);

const colliders = [];
const containerSpecs = [
  [-10, -12, 5, 4, 10, 0x2f5d8a], [11, -10, 5, 4, 10, 0x8a3b2f],
  [-12, 10, 6, 4, 5, 0x3b6e4c], [12, 12, 6, 4, 5, 0x7a6234],
  [0, -22, 18, 8, 4, 0x39414a]
];
for (const [x, z, w, h, d, col] of containerSpecs) {
  const box = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshStandardMaterial({ color: col, roughness: 0.75 }));
  box.position.set(x, h / 2, z);
  scene.add(box);
  colliders.push({ x, z, hw: w / 2 + 0.65, hd: d / 2 + 0.65 });
}

const gunGroup = new THREE.Group();
const gunMesh = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.18, 1.05), new THREE.MeshStandardMaterial({ color: 0x3b4d5e, metalness: 0.5, roughness: 0.35 }));
const muzzleFlash = new THREE.Mesh(new THREE.SphereGeometry(0.14, 6, 6), new THREE.MeshBasicMaterial({ color: 0xffb703 }));
muzzleFlash.position.set(0, 0.04, -0.65);
muzzleFlash.visible = false;
gunGroup.add(gunMesh, muzzleFlash);
gunGroup.position.set(0.32, -0.28, -0.65);
camera.add(gunGroup);

const enemies = [], grenades = [], tracers = [];

function flashMsg(t) {
  msgEl.textContent = t;
  clearTimeout(flashMsg._t);
  flashMsg._t = setTimeout(() => (msgEl.textContent = ''), 900);
}

function triggerHitmarker(isHeadshot) {
  crosshair.classList.add('hit');
  if (isHeadshot) flashMsg('HEADSHOT!');
  clearTimeout(triggerHitmarker._t);
  triggerHitmarker._t = setTimeout(() => crosshair.classList.remove('hit'), 140);
}

function blockedByCover(x, z) {
  return colliders.some(c => Math.abs(x - c.x) < c.hw && Math.abs(z - c.z) < c.hd);
}

function spawnEnemy() {
  if (enemies.length >= 10) return;
  const isDrone = (mode === 'hybrid' && Math.random() < 0.3) || (mode === 'bot' && Math.random() < 0.2);
  const isZombie = mode === 'zombie' || (mode === 'hybrid' && !isDrone);

  const root = new THREE.Group();
  const body = new THREE.Mesh(
    isDrone ? new THREE.OctahedronGeometry(0.65, 0) : new THREE.CapsuleGeometry(0.42, 0.9, 4, 8),
    new THREE.MeshStandardMaterial({ color: isDrone ? 0xd9483b : isZombie ? 0x7da856 : 0x3d6cb9 })
  );
  body.position.y = isDrone ? 0 : 0.9;
  body.userData.isHead = false;

  const head = new THREE.Mesh(
    new THREE.SphereGeometry(0.32, 8, 8),
    new THREE.MeshStandardMaterial({ color: isDrone ? 0xff9f1c : 0xf2c6a0 })
  );
  head.position.y = isDrone ? 0.65 : 1.75;
  head.userData.isHead = true;

  root.add(body, head);

  const ang = Math.random() * Math.PI * 2;
  const dist = 16 + Math.random() * 14;
  const sx = Math.max(-32, Math.min(32, camera.position.x + Math.cos(ang) * dist));
  const sz = Math.max(-32, Math.min(32, camera.position.z + Math.sin(ang) * dist));
  root.position.set(sx, isDrone ? 2.8 : 0, sz);

  body.userData.enemyRoot = root;
  head.userData.enemyRoot = root;

  scene.add(root);
  enemies.push({ root, parts: [body, head], hp: isDrone ? 55 : 65, speed: isDrone ? 4.2 : 3.3, isDrone });
}

function applyGunVisual() {
  const g = weapons[gunIdx];
  gunMesh.scale.z = g.len / 1.05;
  gunMesh.material.color.setHex(g.color);
  muzzleFlash.position.z = -(g.len * 0.62);
}

function reloadGun() {
  const g = weapons[gunIdx];
  if (reloading || g.mag === g.maxMag || g.reserve <= 0) return;
  reloading = true;
  flashMsg('RELOADING...');
  setTimeout(() => {
    const need = g.maxMag - g.mag;
    const take = Math.min(need, g.reserve);
    g.mag += take;
    g.reserve -= take;
    reloading = false;
  }, 900);
}

function throwGrenade() {
  if (nadeCd > 0) return;
  nadeCd = 3.5;
  const m = new THREE.Mesh(new THREE.SphereGeometry(0.18, 6, 6), new THREE.MeshStandardMaterial({ color: 0x355e2b }));
  m.position.copy(camera.position);
  const dir = new THREE.Vector3(0, 0, -1).applyEuler(camera.rotation).normalize();
  scene.add(m);
  grenades.push({ m, vel: dir.multiplyScalar(15).add(new THREE.Vector3(0, 5, 0)), life: 1.4 });
  flashMsg('NADE OUT!');
}

function fireWeapon() {
  const g = weapons[gunIdx];
  if (reloading || fireCd > 0) return;
  if (g.mag <= 0) { reloadGun(); return; }
  g.mag -= 1;
  fireCd = g.cd;
  gunGroup.position.z = -0.48;
  muzzleFlash.visible = true;
  setTimeout(() => (muzzleFlash.visible = false), 55);

  const dir = new THREE.Vector3(0, 0, -1).applyEuler(camera.rotation).normalize();
  const ray = new THREE.Raycaster(camera.position, dir, 0.1, 65);
  const partList = enemies.flatMap(e => e.parts);
  const hits = ray.intersectObjects(partList, false);

  const endPt = hits.length ? hits[0].point : camera.position.clone().addScaledVector(dir, 35);
  const line = new THREE.Line(
    new THREE.BufferGeometry().setFromPoints([camera.position.clone().add(new THREE.Vector3(0, -0.2, 0)), endPt]),
    new THREE.LineBasicMaterial({ color: 0xffd166 })
  );
  scene.add(line);
  tracers.push({ line, life: 0.06 });

  if (hits.length) {
    const hitObj = hits[0].object;
    const enemy = enemies.find(e => e.root === hitObj.userData.enemyRoot);
    if (enemy) {
      const isHead = Boolean(hitObj.userData.isHead);
      enemy.hp -= isHead ? g.dmg * 2 : g.dmg;
      triggerHitmarker(isHead);
      if (enemy.hp <= 0) {
        scene.remove(enemy.root);
        enemies.splice(enemies.indexOf(enemy), 1);
        kills = Math.min(targetKills, kills + 1);
      }
    }
  }
}

document.querySelectorAll('.modes button').forEach(b => b.addEventListener('click', () => {
  document.querySelectorAll('.modes button').forEach(x => x.classList.remove('active'));
  b.classList.add('active');
  mode = b.dataset.mode;
}));

startBtn.addEventListener('click', () => {
  hp = 100; kills = 0; yaw = 0; pitch = 0; reloading = false;
  weapons[0].mag = 30; weapons[0].reserve = 90; weapons[1].mag = 12; weapons[1].reserve = 60;
  camera.position.set(0, 1.7, 16);
  enemies.forEach(e => scene.remove(e.root)); enemies.length = 0;
  for (let i = 0; i < 5; i++) spawnEnemy();
  applyGunVisual();
  running = true;
  lobby.classList.add('hidden');
  hud.classList.remove('hidden');
  flashMsg('GET READY');
});

fireBtn.addEventListener('pointerdown', () => (firing = true));
window.addEventListener('pointerup', () => (firing = false));
adsBtn.addEventListener('click', () => { ads = !ads; camera.fov = ads ? 45 : 70; camera.updateProjectionMatrix(); crosshair.classList.toggle('ads', ads); });
reloadBtn.addEventListener('click', reloadGun);
swapBtn.addEventListener('click', () => { gunIdx = (gunIdx + 1) % weapons.length; applyGunVisual(); flashMsg(weapons[gunIdx].name); });
nadeBtn.addEventListener('click', throwGrenade);

joystick.addEventListener('touchmove', e => {
  e.preventDefault();
  const t = e.touches[0], r = joystick.getBoundingClientRect();
  moveX = Math.max(-1, Math.min(1, (t.clientX - (r.left + r.width / 2)) / 42));
  moveZ = Math.max(-1, Math.min(1, (t.clientY - (r.top + r.height / 2)) / 42));
}, { passive: false });
joystick.addEventListener('touchend', () => { moveX = 0; moveZ = 0; });

renderer.domElement.addEventListener('touchstart', e => {
  for (const t of e.changedTouches) {
    if (t.clientX > window.innerWidth * 0.35 && lookTouchId === null) {
      lookTouchId = t.identifier; lastLookX = t.clientX; lastLookY = t.clientY;
    }
  }
}, { passive: true });
renderer.domElement.addEventListener('touchmove', e => {
  for (const t of e.changedTouches) {
    if (t.identifier === lookTouchId) {
      const sens = ads ? 0.003 : 0.0055;
      yaw -= (t.clientX - lastLookX) * sens;
      pitch = Math.max(-1.1, Math.min(1.1, pitch - (t.clientY - lastLookY) * sens));
      lastLookX = t.clientX; lastLookY = t.clientY;
    }
  }
}, { passive: true });
renderer.domElement.addEventListener('touchend', e => {
  for (const t of e.changedTouches) if (t.identifier === lookTouchId) lookTouchId = null;
});

window.addEventListener('keydown', e => { keys[e.code] = true; if (e.code === 'KeyR') reloadGun(); if (e.code === 'KeyG') throwGrenade(); if (e.code === 'Digit1') { gunIdx = 0; applyGunVisual(); } if (e.code === 'Digit2') { gunIdx = 1; applyGunVisual(); } });
window.addEventListener('keyup', e => { keys[e.code] = false; });
window.addEventListener('resize', () => { camera.aspect = window.innerWidth / window.innerHeight; camera.updateProjectionMatrix(); renderer.setSize(window.innerWidth, window.innerHeight); });

let prev = performance.now();
function loop(now) {
  const dt = Math.min(0.05, (now - prev) / 1000); prev = now;
  if (running) {
    if (keys['ArrowLeft']) yaw += 1.8 * dt;
    if (keys['ArrowRight']) yaw -= 1.8 * dt;
    const kx = (keys['KeyD'] ? 1 : 0) - (keys['KeyA'] ? 1 : 0);
    const kz = (keys['KeyS'] ? 1 : 0) - (keys['KeyW'] ? 1 : 0);
    const mx = Math.max(-1, Math.min(1, moveX + kx));
    const mz = Math.max(-1, Math.min(1, moveZ + kz));

    camera.rotation.y = yaw; camera.rotation.x = pitch;
    const fwd = new THREE.Vector3(-Math.sin(yaw), 0, -Math.cos(yaw));
    const right = new THREE.Vector3(Math.cos(yaw), 0, -Math.sin(yaw));
    const nextPos = camera.position.clone().addScaledVector(fwd, -mz * 7 * dt).addScaledVector(right, mx * 7 * dt);
    nextPos.x = Math.max(-34, Math.min(34, nextPos.x)); nextPos.z = Math.max(-34, Math.min(34, nextPos.z));
    if (!blockedByCover(nextPos.x, nextPos.z)) camera.position.copy(nextPos);

    gunGroup.position.z += (-0.65 - gunGroup.position.z) * 16 * dt;
    fireCd = Math.max(0, fireCd - dt); nadeCd = Math.max(0, nadeCd - dt);
    if (firing) fireWeapon();

    spawnCd += dt;
    if (spawnCd > 1.4) { spawnCd = 0; spawnEnemy(); }

    for (let i = grenades.length - 1; i >= 0; i--) {
      const gr = grenades[i]; gr.life -= dt; gr.vel.y -= 18 * dt; gr.m.position.addScaledVector(gr.vel, dt);
      if (gr.life <= 0 || gr.m.position.y < 0.2) {
        for (let j = enemies.length - 1; j >= 0; j--) {
          if (enemies[j].root.position.distanceTo(gr.m.position) < 7.5) {
            scene.remove(enemies[j].root); enemies.splice(j, 1); kills = Math.min(targetKills, kills + 1);
          }
        }
        scene.remove(gr.m); grenades.splice(i, 1);
      }
    }

    for (let i = enemies.length - 1; i >= 0; i--) {
      const e = enemies[i];
      const pos = e.root.position;
      const d = pos.distanceTo(camera.position);
      const dir = new THREE.Vector3().subVectors(camera.position, pos);
      if (!e.isDrone) dir.y = 0;
      dir.normalize();
      const nx = pos.x + dir.x * e.speed * dt;
      const nz = pos.z + dir.z * e.speed * dt;
      if (!e.isDrone && !blockedByCover(nx, nz)) {
        pos.x = nx;
        pos.z = nz;
      } else if (e.isDrone) {
        pos.addScaledVector(dir, e.speed * dt);
      }
      if (d < 1.8) hp = Math.max(0, hp - 16 * dt);
    }

    mctx.clearRect(0, 0, 84, 84);
    mctx.fillStyle = '#48d17c'; mctx.fillRect(40 + camera.position.x, 40 + camera.position.z, 4, 4);
    mctx.fillStyle = '#ff4d4d';
    for (const e of enemies) mctx.fillRect(40 + e.root.position.x, 40 + e.root.position.z, 3, 3);

    hpTxt.textContent = `HP: ${Math.ceil(hp)}`;
    ammoTxt.textContent = `${weapons[gunIdx].name} ${weapons[gunIdx].mag}/${weapons[gunIdx].reserve}`;
    killTxt.textContent = `KILL: ${kills}/${targetKills}`;
    if (hp <= 0) { running = false; hud.classList.add('hidden'); lobby.classList.remove('hidden'); }
  }

  for (let i = tracers.length - 1; i >= 0; i--) {
    tracers[i].life -= dt;
    if (tracers[i].life <= 0) { scene.remove(tracers[i].line); tracers.splice(i, 1); }
  }
  renderer.render(scene, camera);
  requestAnimationFrame(loop);
}
requestAnimationFrame(loop);
