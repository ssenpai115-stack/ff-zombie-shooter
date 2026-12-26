export function createSpawner() {
  return {
    enemies: [],
    kills: 0,
    wave: 1,
    spawnTimer: 0,

    reset(wave = 1) {
      this.enemies = [];
      this.kills = 0;
      this.wave = wave;
      this.spawnTimer = 0;
    },

    spawnEnemy(mode, width, height) {
      const side = Math.floor(Math.random() * 4);
      let x = 0;
      let y = 0;
      if (side === 0) { x = Math.random() * width; y = -20; }
      else if (side === 1) { x = width + 20; y = Math.random() * height; }
      else if (side === 2) { x = Math.random() * width; y = height + 20; }
      else { x = -20; y = Math.random() * height; }

      const isZombie =
        mode === 'zombie' || (mode === 'hybrid' && Math.random() < 0.6);

      this.enemies.push({
        x,
        y,
        type: isZombie ? 'zombie' : 'bot',
        hp: isZombie ? 40 + this.wave * 10 : 60 + this.wave * 10,
        speed: isZombie ? 1.1 + this.wave * 0.08 : 1.4 + this.wave * 0.06,
        radius: isZombie ? 14 : 15,
      });
    },

    update(dt, mode, width, height, playerX, playerY, firing) {
      this.spawnTimer += dt;
      const maxEnemies = 4 + this.wave * 2;
      if (this.spawnTimer > 1.2 && this.enemies.length < maxEnemies) {
        this.spawnTimer = 0;
        this.spawnEnemy(mode, width, height);
      }

      let damageTaken = 0;
      for (let i = this.enemies.length - 1; i >= 0; i--) {
        const e = this.enemies[i];
        const dx = playerX - e.x;
        const dy = playerY - e.y;
        const dist = Math.hypot(dx, dy) || 1;
        e.x += (dx / dist) * e.speed;
        e.y += (dy / dist) * e.speed;

        if (dist < e.radius + 16) {
          damageTaken += 0.25;
        }

        // Hit check when firing right-ward (auto-aim upgrade next)
        if (firing && e.x > playerX && e.x - playerX < 180 && Math.abs(e.y - playerY) < 28) {
          e.hp -= 4;
          if (e.hp <= 0) {
            this.enemies.splice(i, 1);
            this.kills += 1;
            if (this.kills % 5 === 0) {
              this.wave += 1;
            }
          }
        }
      }

      return damageTaken;
    },
  };
}
