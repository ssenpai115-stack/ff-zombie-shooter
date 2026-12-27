const lobby = document.getElementById('lobby');
const hud = document.getElementById('hud');
const modeLabel = document.getElementById('mode-label');
const hpLabel = document.getElementById('hp-label');
const waveLabel = document.getElementById('wave-label');
const startBtn = document.getElementById('start-btn');
const fireBtn = document.getElementById('fire-btn');
const joystick = document.getElementById('joystick');
const canvas = document.getElementById('game-canvas');
const ctx = canvas.getContext('2d');

let selectedMode = 'bot';
let hp = 100;
let wave = 1;
let kills = 0;
let spawnTimer = 0;
let firing = false;
let moveX = 0;
let moveY = 0;
let player = { x: 0, y: 0 };
let enemies = [];
let lastTime = 0;

document.querySelectorAll('.modes button').forEach((btn) => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.modes button').forEach((b) => b.classList.remove('active'));
    btn.classList.add('active');
    selectedMode = btn.dataset.mode;
  });
});
document.querySelector('.modes button[data-mode="bot"]').classList.add('active');

function resize() {
  canvas.width = window.innerWidth;
  canvas.height = window.innerHeight;
}
window.addEventListener('resize', resize);
resize();

function spawnEnemy(cx, cy) {
  const angle = Math.random() * Math.PI * 2;
  const dist = Math.max(canvas.width, canvas.height) * 0.55;
  const isZombie = selectedMode === 'zombie' || (selectedMode === 'hybrid' && Math.random() < 0.6);
  enemies.push({
    x: cx + Math.cos(angle) * dist,
    y: cy + Math.sin(angle) * dist,
    type: isZombie ? 'zombie' : 'bot',
    hp: 40 + wave * 10,
    speed: isZombie ? 1.15 : 1.4,
    radius: 15,
  });
}

startBtn.addEventListener('click', () => {
  hp = 100;
  wave = 1;
  kills = 0;
  spawnTimer = 0;
  enemies = [];
  player.x = 0;
  player.y = 0;
  lobby.classList.add('hidden');
  hud.classList.remove('hidden');
  modeLabel.textContent = `MODE: ${selectedMode.toUpperCase()}`;
  lastTime = performance.now();
  requestAnimationFrame(loop);
});

fireBtn.addEventListener('touchstart', () => (firing = true));
fireBtn.addEventListener('touchend', () => (firing = false));
fireBtn.addEventListener('mousedown', () => (firing = true));
fireBtn.addEventListener('mouseup', () => (firing = false));

joystick.addEventListener('touchmove', (e) => {
  const t = e.touches[0];
  const r = joystick.getBoundingClientRect();
  moveX = Math.max(-1, Math.min(1, (t.clientX - (r.left + r.width / 2)) / 40));
  moveY = Math.max(-1, Math.min(1, (t.clientY - (r.top + r.height / 2)) / 40));
});
joystick.addEventListener('touchend', () => {
  moveX = 0;
  moveY = 0;
});

function loop(now) {
  const dt = Math.min(0.1, (now - lastTime) / 1000);
  lastTime = now;

  player.x = Math.max(-canvas.width / 2 + 24, Math.min(canvas.width / 2 - 24, player.x + moveX * 3.5));
  player.y = Math.max(-canvas.height / 2 + 24, Math.min(canvas.height / 2 - 24, player.y + moveY * 3.5));

  const cx = canvas.width / 2 + player.x;
  const cy = canvas.height / 2 + player.y;

  spawnTimer += dt;
  if (spawnTimer > 1.2 && enemies.length < 4 + wave * 2) {
    spawnTimer = 0;
    spawnEnemy(cx, cy);
  }

  for (let i = enemies.length - 1; i >= 0; i--) {
    const e = enemies[i];
    const dx = cx - e.x;
    const dy = cy - e.y;
    const dist = Math.hypot(dx, dy) || 1;
    e.x += (dx / dist) * e.speed;
    e.y += (dy / dist) * e.speed;

    if (dist < e.radius + 16) hp = Math.max(0, hp - 0.25);

    if (firing && e.x > cx && e.x - cx < 190 && Math.abs(e.y - cy) < 30) {
      e.hp -= 4;
      if (e.hp <= 0) {
        enemies.splice(i, 1);
        kills += 1;
        if (kills % 5 === 0) wave += 1;
      }
    }
  }

  hpLabel.textContent = `HP: ${Math.ceil(hp)}`;
  waveLabel.textContent = `WAVE: ${wave} | KILLS: ${kills}`;

  ctx.fillStyle = '#243b28';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  ctx.strokeStyle = 'rgba(255,255,255,0.08)';
  for (let x = 0; x < canvas.width; x += 48) {
    ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, canvas.height); ctx.stroke();
  }
  for (let y = 0; y < canvas.height; y += 48) {
    ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(canvas.width, y); ctx.stroke();
  }

  enemies.forEach((e) => {
    ctx.fillStyle = e.type === 'zombie' ? '#8ce04c' : '#ff4d4d';
    ctx.beginPath();
    ctx.arc(e.x, e.y, e.radius, 0, Math.PI * 2);
    ctx.fill();
  });

  ctx.fillStyle = '#48d17c';
  ctx.beginPath();
  ctx.arc(cx, cy, 16, 0, Math.PI * 2);
  ctx.fill();

  if (firing) {
    ctx.strokeStyle = '#ffdf59';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx + 190, cy);
    ctx.stroke();
  }

  if (hp <= 0) {
    hud.classList.add('hidden');
    lobby.classList.remove('hidden');
    return;
  }

  requestAnimationFrame(loop);
}
