import * as THREE from 'three';

const lobby = document.getElementById('lobby');
const hud = document.getElementById('hud');
const modeLabel = document.getElementById('mode-label');
const hpLabel = document.getElementById('hp-label');
const hpFill = document.getElementById('hp-fill');
const waveLabel = document.getElementById('wave-label');
const startBtn = document.getElementById('start-btn');
const lobbyBtn = document.getElementById('lobby-btn');
const fireBtn = document.getElementById('fire-btn');
const joystick = document.getElementById('joystick');

let selectedMode = 'bot';
let running = false;
let hp = 100;
let wave = 1;
let kills = 0;
let firing = false;
let fireCooldown = 0;
let moveX = 0;
let moveZ = 0;
let spawnTimer = 0;

// Three.js Setup (2GB RAM friendly: low pixelRatio, fog, simple lights)
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x1b2b22);
scene.fog = new THREE.FogExp2(0x1b2b22, 0.022);

const camera = new THREE.PerspectiveCamera(62, window.innerWidth / window.innerHeight, 0.1, 120);
const renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'low-power' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
renderer.setSize(window.innerWidth, window.innerHeight);
document.body.appendChild(renderer.domElement);

const hemi = new THREE.HemisphereLight(0xdff5e6, 0x243326, 1.15);
scene.add(hemi);
const dirLight = new THREE.DirectionalLight(0xfff0d4, 1.1);
dirLight.position.set(14, 24, 10);
scene.add(dirLight);

// Procedural Grass Canvas Texture (1K-style lightweight)
const texCanvas = document.createElement('canvas');
texCanvas.width = 256;
texCanvas.height = 256;
const tctx = texCanvas.getContext('2d');
tctx.fillStyle = '#2d4c34';
tctx.fillRect(0, 0, 256, 256);
for (let i = 0; i < 1800; i++) {
  tctx.fillStyle = i % 2 === 0 ? 'rgba(95,155,90,0.28)' : 'rgba(20,38,24,0.35)';
  tctx.fillRect(Math.random() * 256, Math.random() * 256, 3, 7);
}
const grassTex = new THREE.CanvasTexture(texCanvas);
grassTex.wrapS = grassTex.wrapT = THREE.RepeatWrapping;
grassTex.repeat.set(18, 18);

const ground = new THREE.Mesh(
  new THREE.PlaneGeometry(90, 90),
  new THREE.MeshStandardMaterial({ map: grassTex, roughness: 0.9 })
);
ground.rotation.x = -Math.PI / 2;
scene.add(ground);

// Arena Cover Crates (Free Fire vibe)
const coverMat = new THREE.MeshStandardMaterial({ color: 0x6e543b, roughness: 0.8 });
const crateGeo = new THREE.BoxGeometry(2.4, 2.2, 2.4);
[[-8, -6], [9, -5], [-7, 9], [8, 10], [0, -13]].forEach(([x, z]) => {
  const m = new THREE.Mesh(crateGeo, coverMat);
  m.position.set(x, 1.1, z);
  scene.add(m);
});

// Player 3D Rig + Rifle
const playerRig = new THREE.Group();
const bodyMesh = new THREE.Mesh(
  new THREE.CapsuleGeometry(0.45, 1.0, 4, 8),
  new THREE.MeshStandardMaterial({ color: 0x38b66c })
);
bodyMesh.position.y = 1.0;
const gunMesh = new THREE.Mesh(
  new THREE.BoxGeometry(0.16, 0.2, 1.25),
  new THREE.MeshStandardMaterial({ color: 0x222629, metalness: 0.5, roughness: 0.4 })
);
gunMesh.position.set(0.42, 1.35, -0.65);
playerRig.add(bodyMesh, gunMesh);
scene.add(playerRig);

const tracers = [];
const enemies = [];

function spawnEnemy() {
  const angle = Math.random() * Math.PI * 2;
  const dist = 20 + Math.random() * 12;
  const isZombie = selectedMode === 'zombie' || (selectedMode === 'hybrid' && Math.random() < 0.65);

  const g = new THREE.Group();
  const torso = new THREE.Mesh(
    new THREE.CapsuleGeometry(0.42, 0.95, 4, 8),
    new THREE.MeshStandardMaterial({ color: isZombie ? 0x76b843 : 0xd94336 })
  );
  torso.position.y = 0.95;
  const head = new THREE.Mesh(
    new THREE.SphereGeometry(0.32, 8, 8),
    new THREE.MeshStandardMaterial({ color: isZombie ? 0x9bd162 : 0xf0b58d })
  );
  head.position.y = 1.75;
  g.add(torso, head);
  g.position.set(playerRig.position.x + Math.cos(angle) * dist, 0, playerRig.position.z + Math.sin(angle) * dist);
  scene.add(g);

  enemies.push({
    mesh: g,
    hp: isZombie ? 45 + wave * 12 : 60 + wave * 10,
    speed: isZombie ? 3.2 + wave * 0.15 : 3.8 + wave * 0.12,
  });
}

function shootNearest() {
  if (!enemies.length) return;
  let target = null;
  let best = 28;
  for (const e of enemies) {
    const d = e.mesh.position.distanceTo(playerRig.position);
    if (d < best) { best = d; target = e; }
  }
  if (!target) return;

  playerRig.lookAt(target.mesh.position.x, 0, target.mesh.position.z);

  const start = new THREE.Vector3(playerRig.position.x, 1.35, playerRig.position.z);
  const end = new THREE.Vector3(target.mesh.position.x, 1.25, target.mesh.position.z);
  const line = new THREE.Line(
    new THREE.BufferGeometry().setFromPoints([start, end]),
    new THREE.LineBasicMaterial({ color: 0xffd166 })
  );
  scene.add(line);
  tracers.push({ line, life: 0.08 });

  target.hp -= 24;
  if (target.hp <= 0) {
    scene.remove(target.mesh);
    enemies.splice(enemies.indexOf(target), 1);
    kills += 1;
    if (kills % 5 === 0) wave += 1;
  }
}

document.querySelectorAll('.modes button').forEach((btn) => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.modes button').forEach((b) => b.classList.remove('active'));
    btn.classList.add('active');
    selectedMode = btn.dataset.mode;
  });
});
document.querySelector('.modes button[data-mode="bot"]').classList.add('active');

function resetMatch() {
  hp = 100; wave = 1; kills = 0; spawnTimer = 0;
  playerRig.position.set(0, 0, 0);
  enemies.forEach((e) => scene.remove(e.mesh));
  enemies.length = 0;
  for (let i = 0; i < 4; i++) spawnEnemy();
}

startBtn.addEventListener('click', () => {
  resetMatch();
  running = true;
  lobby.classList.add('hidden');
  hud.classList.remove('hidden');
  modeLabel.textContent = selectedMode.toUpperCase();
});

lobbyBtn.addEventListener('click', () => {
  running = false;
  hud.classList.add('hidden');
  lobby.classList.remove('hidden');
});

fireBtn.addEventListener('touchstart', (e) => { e.preventDefault(); firing = true; }, { passive: false });
fireBtn.addEventListener('touchend', () => (firing = false));
fireBtn.addEventListener('mousedown', () => (firing = true));
fireBtn.addEventListener('mouseup', () => (firing = false));

joystick.addEventListener('touchmove', (e) => {
  e.preventDefault();
  const t = e.touches[0];
  const r = joystick.getBoundingClientRect();
  moveX = Math.max(-1, Math.min(1, (t.clientX - (r.left + r.width / 2)) / 42));
  moveZ = Math.max(-1, Math.min(1, (t.clientY - (r.top + r.height / 2)) / 42));
}, { passive: false });
joystick.addEventListener('touchend', () => { moveX = 0; moveZ = 0; });

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

let prev = performance.now();
function animate(now) {
  const dt = Math.min(0.05, (now - prev) / 1000);
  prev = now;

  if (running) {
    playerRig.position.x = Math.max(-38, Math.min(38, playerRig.position.x + moveX * 7.5 * dt));
    playerRig.position.z = Math.max(-38, Math.min(38, playerRig.position.z + moveZ * 7.5 * dt));
    if (Math.hypot(moveX, moveZ) > 0.15 && !firing) {
      playerRig.rotation.y = Math.atan2(moveX, moveZ);
    }

    spawnTimer += dt;
    if (spawnTimer > 1.5 && enemies.length < 5 + wave * 2) {
      spawnTimer = 0;
      spawnEnemy();
    }

    fireCooldown -= dt;
    if (firing && fireCooldown <= 0) {
      fireCooldown = 0.22;
      shootNearest();
    }

    for (let i = enemies.length - 1; i >= 0; i--) {
      const e = enemies[i];
      const dir = new THREE.Vector3().subVectors(playerRig.position, e.mesh.position);
      dir.y = 0;
      const dist = dir.length() || 1;
      dir.normalize();
      e.mesh.position.addScaledVector(dir, e.speed * dt);
      e.mesh.lookAt(playerRig.position.x, 0, playerRig.position.z);
      if (dist < 1.5) hp = Math.max(0, hp - 14 * dt);
    }

    hpLabel.textContent = Math.ceil(hp);
    hpFill.style.width = `${hp}%`;
    waveLabel.textContent = `W${wave} • K${kills}`;

    if (hp <= 0) {
      running = false;
      hud.classList.add('hidden');
      lobby.classList.remove('hidden');
    }
  }

  for (let i = tracers.length - 1; i >= 0; i--) {
    tracers[i].life -= dt;
    if (tracers[i].life <= 0) {
      scene.remove(tracers[i].line);
      tracers.splice(i, 1);
    }
  }

  // Third-person shooter camera
  camera.position.lerp(
    new THREE.Vector3(playerRig.position.x, 7.2, playerRig.position.z + 10.5),
    0.12
  );
  camera.lookAt(playerRig.position.x, 1.2, playerRig.position.z - 1.5);

  renderer.render(scene, camera);
  requestAnimationFrame(animate);
}
requestAnimationFrame(animate);
