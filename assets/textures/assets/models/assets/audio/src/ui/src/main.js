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
let firing = false;
let moveX = 0;
let moveY = 0;
let player = { x: 0, y: 0, score: 0 };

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

startBtn.addEventListener('click', () => {
  lobby.classList.add('hidden');
  hud.classList.remove('hidden');
  modeLabel.textContent = `MODE: ${selectedMode.toUpperCase()}`;
  hpLabel.textContent = `HP: ${hp}`;
  waveLabel.textContent = `WAVE: ${wave}`;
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

function loop() {
  player.x = Math.max(-canvas.width / 2 + 20, Math.min(canvas.width / 2 - 20, player.x + moveX * 3.5));
  player.y = Math.max(-canvas.height / 2 + 20, Math.min(canvas.height / 2 - 20, player.y + moveY * 3.5));

  ctx.fillStyle = '#243b28';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // Arena grid (placeholder until PBR grass + 3D engine hookup)
  ctx.strokeStyle = 'rgba(255,255,255,0.08)';
  for (let x = 0; x < canvas.width; x += 48) {
    ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, canvas.height); ctx.stroke();
  }
  for (let y = 0; y < canvas.height; y += 48) {
    ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(canvas.width, y); ctx.stroke();
  }

  const cx = canvas.width / 2 + player.x;
  const cy = canvas.height / 2 + player.y;

  ctx.fillStyle = '#48d17c';
  ctx.beginPath();
  ctx.arc(cx, cy, 16, 0, Math.PI * 2);
  ctx.fill();

  if (firing) {
    ctx.strokeStyle = '#ffdf59';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx + 140, cy);
    ctx.stroke();
  }

  requestAnimationFrame(loop);
}
