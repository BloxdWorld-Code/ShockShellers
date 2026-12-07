
const canvas = document.getElementById('gameCanvas');
const ctx = canvas.getContext('2d', { alpha: false });
const overlay = document.getElementById('overlay');
const startBtn = document.getElementById('startBtn');

const W = 960;
const H = 540;
canvas.width = W;
canvas.height = H;

generateTextures();

// Engine State
let isPlaying = false;
let isMouseDown = false;
let lastTime = 0;
let keys = {};
let zBuffer = new Array(W).fill(100);
let particles = [];
let tracers = [];
let screenFlash = 0;
let hitMarkerTimer = 0;
let gunRecoil = 0;
let walkBob = 0;

// Player State (Includes 3D vertical jump Z and vertical look pitch)
const player = {
  x: 2.5,
  y: 2.5,
  z: 0,
  vz: 0,
  isGrounded: true,
  pitch: 0,
  dirX: 1,
  dirY: 0,
  planeX: 0,
  planeY: 0.66,
  hp: 100,
  maxHp: 100,
  kills: 0,
  deaths: 0,
  weaponIdx: 0,
  ammo: WEAPONS.map(w => w.mag),
  fireTimer: 0,
  reloadTimer: 0
};

let bots = [];

function spawnPosition() {
  for (let attempts = 0; attempts < 200; attempts++) {
    const rx = Math.floor(Math.random() * (MAP_SIZE - 2)) + 1.5;
    const ry = Math.floor(Math.random() * (MAP_SIZE - 2)) + 1.5;
    if (WORLD_MAP[Math.floor(ry)][Math.floor(rx)] === 0) {
      return { x: rx, y: ry };
    }
  }
  return { x: 2.5, y: 2.5 };
}

function hasLineOfSight(x1, y1, x2, y2) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const dist = Math.hypot(dx, dy);
  const steps = Math.ceil(dist * 5);
  for (let i = 1; i < steps; i++) {
    const t = i / steps;
    const cx = Math.floor(x1 + dx * t);
    const cy = Math.floor(y1 + dy * t);
    if (WORLD_MAP[cy] && WORLD_MAP[cy][cx] > 0) return false;
  }
  return true;
}

function spawnExplosion(x, y, z, color, count = 16) {
  for (let i = 0; i < count; i++) {
    const angle = Math.random() * Math.PI * 2;
    const speed = 1.2 + Math.random() * 4.2;
    particles.push({
      x,
      y,
      z,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      vz: 1.5 + Math.random() * 3.5,
      color,
      life: 0.55 + Math.random() * 0.4
    });
  }
}

function moveEntity(ent, moveX, moveY) {
  const pad = 0.26;
  const nextX = Math.floor(ent.x + moveX + Math.sign(moveX) * pad);
  const currY = Math.floor(ent.y);
  if (WORLD_MAP[currY] && WORLD_MAP[currY][nextX] === 0) {
    ent.x += moveX;
  }

  const currX = Math.floor(ent.x);
  const nextY = Math.floor(ent.y + moveY + Math.sign(moveY) * pad);
  if (WORLD_MAP[nextY] && WORLD_MAP[nextY][currX] === 0) {
    ent.y += moveY;
  }
}

function shootWeapon() {
  const w = WEAPONS[player.weaponIdx];
  if (player.reloadTimer > 0 || player.fireTimer > 0) return;

  if (player.ammo[player.weaponIdx] <= 0) {
    player.reloadTimer = w.reloadTime;
    return;
  }

  player.ammo[player.weaponIdx]--;
  player.fireTimer = w.rate;
  gunRecoil = 22;

  if (player.ammo[player.weaponIdx] === 0) {
    player.reloadTimer = w.reloadTime;
  }

  const sortedBots = [...bots]
    .filter(b => b.hp > 0)
    .sort((a, b) => Math.hypot(a.x - player.x, a.y - player.y) - Math.hypot(b.x - player.x, b.y - player.y));

  const horizon = H / 2 + player.pitch;
  const invDet = 1.0 / (player.planeX * player.dirY - player.dirX * player.planeY);

  // Fire all pellets (1 for standard guns, 7 for Scrambler Shotgun)
  for (let p = 0; p < w.pellets; p++) {
    const spreadX = (Math.random() - 0.5) * w.spread * W;
    const spreadY = (Math.random() - 0.5) * w.spread * H;
    const aimX = W / 2 + spreadX;
    const aimY = H / 2 + spreadY;

    // Visual 3D bullet tracer
    tracers.push({
      endX: aimX,
      endY: aimY,
      color: w.color,
      life: 0.08
    });

    for (const bot of sortedBots) {
      if (bot.hp <= 0) continue;

      const dx = bot.x - player.x;
      const dy = bot.y - player.y;
      const transformX = invDet * (player.dirY * dx - player.dirX * dy);
      const transformY = invDet * (-player.planeY * dx + player.planeX * dy);

      if (transformY > 0.2) {
        const screenX = (W / 2) * (1 + transformX / transformY);
        const eggH = (H / transformY) * 0.75;
        const eggW = eggH * 0.68;
        const verticalShift = ((player.z - bot.z) * H * 0.45) / transformY;
        const screenY = horizon + (H / transformY) * 0.12 + verticalShift;

        const hitX = Math.abs(screenX - aimX) < Math.max(16, eggW * 0.55);
        const hitY = Math.abs(screenY - aimY) < Math.max(22, eggH * 0.55);

        if (hitX && hitY && hasLineOfSight(player.x, player.y, bot.x, bot.y)) {
          bot.hp -= w.dmg;
          bot.hurtFlash = 0.14;
          hitMarkerTimer = 0.16;
          spawnExplosion(bot.x, bot.y, bot.z + 0.1, '#facc15', 6);

          if (bot.hp <= 0) {
            player.kills++;
            spawnExplosion(bot.x, bot.y, bot.z + 0.15, '#fbbf24', 28);
            spawnExplosion(bot.x, bot.y, bot.z + 0.15, '#ffffff', 16);
            bot.respawnTimer = 3.0;
          }
          break;
        }
      }
    }
  }
}

function initBots() {
  bots = [];
  for (let i = 0; i < 5; i++) {
    const pos = spawnPosition();
    bots.push({
      id: i,
      name: BOT_NAMES[i],
      color: BOT_COLORS[i],
      x: pos.x,
      y: pos.y,
      z: 0,
      jumpPhase: Math.random() * Math.PI * 2,
      hp: 100,
      state: 'PATROL',
      targetX: pos.x,
      targetY: pos.y,
      strafeDir: Math.random() < 0.5 ? 1 : -1,
      strafeTimer: 1.5,
      shootTimer: 0.9 + Math.random(),
      hurtFlash: 0,
      respawnTimer: 0
    });
  }
}

function updateBots(dt) {
  for (const bot of bots) {
    if (bot.hp <= 0) {
      bot.respawnTimer -= dt;
      if (bot.respawnTimer <= 0) {
        const pos = spawnPosition();
        bot.x = pos.x;
        bot.y = pos.y;
        bot.z = 0;
        bot.hp = 100;
        bot.state = 'PATROL';
      }
      continue;
    }

    if (bot.hurtFlash > 0) bot.hurtFlash -= dt;

    const dx = player.x - bot.x;
    const dy = player.y - bot.y;
    const distToPlayer = Math.hypot(dx, dy);
    const canSeePlayer = distToPlayer < 13 && hasLineOfSight(bot.x, bot.y, player.x, player.y);

    if (bot.hp < 35 && canSeePlayer) {
      bot.state = 'RETREAT';
    } else if (canSeePlayer) {
      bot.state = 'COMBAT';
    } else {
      bot.state = 'PATROL';
    }

    const speed = 2.7 * dt;

    if (bot.state === 'COMBAT') {
      bot.jumpPhase += dt * 7;
      bot.z = Math.abs(Math.sin(bot.jumpPhase)) * 0.22;

      bot.strafeTimer -= dt;
      if (bot.strafeTimer <= 0) {
        bot.strafeDir *= -1;
        bot.strafeTimer = 0.7 + Math.random() * 1.1;
      }

      const angleToPlayer = Math.atan2(dy, dx);
      const strafeAngle = angleToPlayer + (Math.PI / 2) * bot.strafeDir;
      let moveX = Math.cos(strafeAngle) * speed;
      let moveY = Math.sin(strafeAngle) * speed;

      if (distToPlayer > 6.5) {
        moveX += Math.cos(angleToPlayer) * speed * 0.75;
        moveY += Math.sin(angleToPlayer) * speed * 0.75;
      } else if (distToPlayer < 3.5) {
        moveX -= Math.cos(angleToPlayer) * speed * 0.75;
        moveY -= Math.sin(angleToPlayer) * speed * 0.75;
      }
      moveEntity(bot, moveX, moveY);

      bot.shootTimer -= dt;
      if (bot.shootTimer <= 0) {
        bot.shootTimer = 0.65 + Math.random() * 0.45;
        const hitChance = Math.max(0.22, 0.74 - distToPlayer * 0.04);
        if (Math.random() < hitChance) {
          player.hp = Math.max(0, player.hp - 11);
          screenFlash = 0.35;
          if (player.hp === 0) {
            player.deaths++;
            const pos = spawnPosition();
            player.x = pos.x;
            player.y = pos.y;
            player.z = 0;
            player.hp = 100;
            player.ammo = WEAPONS.map(w => w.mag);
            player.reloadTimer = 0;
          }
        }
      }
    } else if (bot.state === 'RETREAT') {
      bot.z = 0;
      const awayAngle = Math.atan2(-dy, -dx);
      moveEntity(bot, Math.cos(awayAngle) * speed * 1.15, Math.sin(awayAngle) * speed * 1.15);
    } else {
      bot.z = 0;
      const tdx = bot.targetX - bot.x;
      const tdy = bot.targetY - bot.y;
      const tDist = Math.hypot(tdx, tdy);
      if (tDist < 0.6) {
        const nextPos = spawnPosition();
        bot.targetX = nextPos.x;
        bot.targetY = nextPos.y;
      } else {
        moveEntity(bot, (tdx / tDist) * speed * 0.85, (tdy / tDist) * speed * 0.85);
      }
    }
  }
}

function update(dt) {
  if (player.fireTimer > 0) player.fireTimer -= dt;
  if (gunRecoil > 0) gunRecoil = Math.max(0, gunRecoil - dt * 95);
  if (screenFlash > 0) screenFlash = Math.max(0, screenFlash - dt * 1.5);
  if (hitMarkerTimer > 0) hitMarkerTimer = Math.max(0, hitMarkerTimer - dt);

  if (isMouseDown && WEAPONS[player.weaponIdx].auto) {
    shootWeapon();
  }

  if (player.reloadTimer > 0) {
    player.reloadTimer -= dt;
    if (player.reloadTimer <= 0) {
      player.ammo[player.weaponIdx] = WEAPONS[player.weaponIdx].mag;
    }
  }

  if (!player.isGrounded) {
    player.z += player.vz * dt;
    player.vz -= 2.6 * dt;
    if (player.z <= 0) {
      player.z = 0;
      player.vz = 0;
      player.isGrounded = true;
    }
  }

  const moveSpeed = 4.6 * dt;
  let moving = false;
  let mx = 0;
  let my = 0;

  if (keys['KeyW']) { mx += player.dirX; my += player.dirY; moving = true; }
  if (keys['KeyS']) { mx -= player.dirX; my -= player.dirY; moving = true; }
  if (keys['KeyA']) { mx -= player.planeX; my -= player.planeY; moving = true; }
  if (keys['KeyD']) { mx += player.planeX; my += player.planeY; moving = true; }

  if (moving) {
    const len = Math.hypot(mx, my);
    moveEntity(player, (mx / len) * moveSpeed, (my / len) * moveSpeed);
    if (player.isGrounded) walkBob += dt * 13;
  } else {
    walkBob = 0;
  }

  for (let i = particles.length - 1; i >= 0; i--) {
    const p = particles[i];
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.z += p.vz * dt;
    p.vz -= 7.5 * dt;
    if (p.z < -0.45) {
      p.z = -0.45;
      p.vz *= -0.4;
    }
    p.life -= dt;
    if (p.life <= 0) particles.splice(i, 1);
  }

  for (let i = tracers.length - 1; i >= 0; i--) {
    tracers[i].life -= dt;
    if (tracers[i].life <= 0) tracers.splice(i, 1);
  }

  updateBots(dt);
}

function render() {
  const horizon = Math.floor(H / 2 + player.pitch);

  // Sky Gradient
  const skyGrad = ctx.createLinearGradient(0, 0, 0, Math.max(1, horizon));
  skyGrad.addColorStop(0, '#0369a1');
  skyGrad.addColorStop(1, '#bae6fd');
  ctx.fillStyle = skyGrad;
  ctx.fillRect(0, 0, W, Math.max(0, horizon));

  // 3D Perspective Arena Floor
  const floorGrad = ctx.createLinearGradient(0, Math.min(H - 1, horizon), 0, H);
  floorGrad.addColorStop(0, '#334155');
  floorGrad.addColorStop(1, '#0f172a');
  ctx.fillStyle = floorGrad;
  ctx.fillRect(0, Math.max(0, horizon), W, H - Math.max(0, horizon));

  // 3D Raycasting Wall Pass
  for (let x = 0; x < W; x += 2) {
    const cameraX = (2 * x) / W - 1;
    const rayDirX = player.dirX + player.planeX * cameraX;
    const rayDirY = player.dirY + player.planeY * cameraX;

    let mapX = Math.floor(player.x);
    let mapY = Math.floor(player.y);

    const deltaDistX = Math.abs(1 / (rayDirX || 0.0001));
    const deltaDistY = Math.abs(1 / (rayDirY || 0.0001));

    let stepX, stepY, sideDistX, sideDistY;
    if (rayDirX < 0) {
      stepX = -1;
      sideDistX = (player.x - mapX) * deltaDistX;
    } else {
      stepX = 1;
      sideDistX = (mapX + 1.0 - player.x) * deltaDistX;
    }
    if (rayDirY < 0) {
      stepY = -1;
      sideDistY = (player.y - mapY) * deltaDistY;
    } else {
      stepY = 1;
      sideDistY = (mapY + 1.0 - player.y) * deltaDistY;
    }

    let hit = 0;
    let side = 0;
    while (hit === 0) {
      if (sideDistX < sideDistY) {
        sideDistX += deltaDistX;
        mapX += stepX;
        side = 0;
      } else {
        sideDistY += deltaDistY;
        mapY += stepY;
        side = 1;
      }
      if (WORLD_MAP[mapY] && WORLD_MAP[mapY][mapX] > 0) {
        hit = WORLD_MAP[mapY][mapX];
      }
    }

    const perpWallDist = Math.max(0.05, side === 0 ? sideDistX - deltaDistX : sideDistY - deltaDistY);
    zBuffer[x] = perpWallDist;
    zBuffer[x + 1] = perpWallDist;

    const lineHeight = Math.floor(H / perpWallDist);
    const jumpOffset = (player.z * H * 0.45) / perpWallDist;
    const wallTop = Math.floor(-lineHeight / 2 + horizon + jumpOffset);
    const drawStart = Math.max(0, wallTop);
    const drawEnd = Math.min(H, wallTop + lineHeight);

    let wallX = side === 0 ? player.y + perpWallDist * rayDirY : player.x + perpWallDist * rayDirX;
    wallX -= Math.floor(wallX);
    let texX = Math.floor(wallX * TEX_SIZE);
    if ((side === 0 && rayDirX > 0) || (side === 1 && rayDirY < 0)) {
      texX = TEX_SIZE - texX - 1;
    }

    ctx.drawImage(
      textures[hit],
      texX, 0, 1, TEX_SIZE,
      x, wallTop, 2, lineHeight
    );

    const shade = Math.min(0.75, perpWallDist * 0.055 + (side === 1 ? 0.18 : 0));
    ctx.fillStyle = `rgba(10, 15, 30, ${shade})`;
    ctx.fillRect(x, drawStart, 2, Math.max(0, drawEnd - drawStart));
  }

  // Sort 3D Entities (Bots + Particles) from farthest to nearest
  const sprites = [];
  for (const bot of bots) {
    if (bot.hp > 0) {
      sprites.push({
        type: 'bot',
        obj: bot,
        x: bot.x,
        y: bot.y,
        dist: (player.x - bot.x) ** 2 + (player.y - bot.y) ** 2
      });
    }
  }
  for (const p of particles) {
    sprites.push({
      type: 'particle',
      obj: p,
      x: p.x,
      y: p.y,
      dist: (player.x - p.x) ** 2 + (player.y - p.y) ** 2
    });
  }
  sprites.sort((a, b) => b.dist - a.dist);

  const invDet = 1.0 / (player.planeX * player.dirY - player.dirX * player.planeY);
  for (const sp of sprites) {
    const dx = sp.x - player.x;
    const dy = sp.y - player.y;
    const transformX = invDet * (player.dirY * dx - player.dirX * dy);
    const transformY = invDet * (-player.planeY * dx + player.planeX * dy);

    if (transformY <= 0.15) continue;

    const screenX = Math.floor((W / 2) * (1 + transformX / transformY));
    if (screenX < -120 || screenX > W + 120) continue;

    const checkX = Math.max(0, Math.min(W - 1, screenX));
    if (transformY > zBuffer[checkX]) continue;

    if (sp.type === 'particle') {
      const p = sp.obj;
      const size = Math.max(3, (H / transformY) * 0.06);
      const verticalShift = ((player.z - p.z) * H * 0.45) / transformY;
      const screenY = horizon + verticalShift;
      ctx.fillStyle = p.color;
      ctx.fillRect(screenX - size / 2, screenY - size / 2, size, size);
    } else {
      const bot = sp.obj;
      const eggH = (H / transformY) * 0.74;
      const eggW = eggH * 0.68;
      const groundShift = (player.z * H * 0.45) / transformY;
      const jumpShift = ((player.z - bot.z) * H * 0.45) / transformY;
      const groundY = horizon + (H / transformY) * 0.12 + groundShift;
      const eggY = horizon + (H / transformY) * 0.12 + jumpShift;

      // Ground Shadow
      ctx.fillStyle = 'rgba(0, 0, 0, 0.42)';
      ctx.beginPath();
      ctx.ellipse(screenX, groundY + eggH * 0.45, eggW * 0.55, eggH * 0.12, 0, 0, Math.PI * 2);
      ctx.fill();

      // 3D Shaded Egg Mesh
      const grad = ctx.createRadialGradient(
        screenX - eggW * 0.18, eggY - eggH * 0.15, eggW * 0.05,
        screenX, eggY, eggH * 0.6
      );
      if (bot.hurtFlash > 0) {
        grad.addColorStop(0, '#ffffff');
        grad.addColorStop(1, '#ef4444');
      } else {
        grad.addColorStop(0, '#fffbeb');
        grad.addColorStop(0.65, '#fef3c7');
        grad.addColorStop(1, '#b45309');
      }

      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.ellipse(screenX, eggY, eggW / 2, eggH / 2, 0, 0, Math.PI * 2);
      ctx.fill();

      // Tactical Bandana
      ctx.fillStyle = bot.color;
      ctx.fillRect(screenX - eggW * 0.46, eggY - eggH * 0.16, eggW * 0.92, eggH * 0.14);

      // Bot Eyes
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(screenX - eggW * 0.22, eggY - eggH * 0.12, eggW * 0.12, eggH * 0.07);
      ctx.fillRect(screenX + eggW * 0.10, eggY - eggH * 0.12, eggW * 0.12, eggH * 0.07);

      // Bot Gun
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(screenX + eggW * 0.25, eggY + eggH * 0.05, eggW * 0.45, eggH * 0.1);

      // Name & Health Bar
      if (transformY < 11) {
        const barW = Math.max(42, eggW * 0.9);
        const barY = eggY - eggH * 0.68;
        ctx.fillStyle = 'rgba(0, 0, 0, 0.65)';
        ctx.fillRect(screenX - barW / 2, barY, barW, 6);
        ctx.fillStyle = '#22c55e';
        ctx.fillRect(screenX - barW / 2, barY, barW * (bot.hp / 100), 6);

        ctx.fillStyle = '#ffffff';
        ctx.font = 'bold 12px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(bot.name, screenX, barY - 4);
      }
    }
  }

  // First-Person Viewmodel Weapon
  const w = WEAPONS[player.weaponIdx];
  const bobX = Math.cos(walkBob) * 8;
  const bobY = Math.abs(Math.sin(walkBob)) * 8;
  const gunX = W * 0.68 + bobX;
  const gunY = H - 125 + bobY + gunRecoil;

  for (const tr of tracers) {
    ctx.strokeStyle = tr.color;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(gunX + 24, gunY - 30);
    ctx.lineTo(tr.endX, tr.endY);
    ctx.stroke();
  }

  ctx.fillStyle = '#1e293b';
  ctx.fillRect(gunX, gunY, 48, 150);
  ctx.fillStyle = w.color;
  ctx.fillRect(gunX + 8, gunY - 25, 32, 85);
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(gunX + 16, gunY - w.barrelLen, 16, w.barrelLen);

  if (screenFlash > 0) {
    ctx.fillStyle = `rgba(220, 38, 38, ${screenFlash})`;
    ctx.fillRect(0, 0, W, H);
  }

  // Crosshair & Hitmarker
  ctx.strokeStyle = '#22c55e';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(W / 2 - 12, H / 2);
  ctx.lineTo(W / 2 + 12, H / 2);
  ctx.moveTo(W / 2, H / 2 - 12);
  ctx.lineTo(W / 2, H / 2 + 12);
  ctx.stroke();

  if (hitMarkerTimer > 0) {
    ctx.strokeStyle = '#ef4444';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(W / 2 - 9, H / 2 - 9);
    ctx.lineTo(W / 2 - 3, H / 2 - 3);
    ctx.moveTo(W / 2 + 9, H / 2 - 9);
    ctx.lineTo(W / 2 + 3, H / 2 - 3);
    ctx.moveTo(W / 2 - 9, H / 2 + 9);
    ctx.lineTo(W / 2 - 3, H / 2 + 3);
    ctx.moveTo(W / 2 + 9, H / 2 + 9);
    ctx.lineTo(W / 2 + 3, H / 2 + 3);
    ctx.stroke();
  }

  renderHUD();
}

function renderHUD() {
  const w = WEAPONS[player.weaponIdx];

  // Health Bar
  ctx.fillStyle = 'rgba(15, 23, 42, 0.85)';
  ctx.fillRect(20, H - 65, 220, 45);
  ctx.fillStyle = player.hp > 35 ? '#22c55e' : '#ef4444';
  ctx.fillRect(28, H - 55, 204 * (player.hp / player.maxHp), 25);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 16px sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(`SHELL HP: ${player.hp}%`, 36, H - 37);

  // Weapon & Ammo Box
  ctx.fillStyle = 'rgba(15, 23, 42, 0.85)';
  ctx.fillRect(W - 280, H - 75, 260, 55);
  ctx.fillStyle = w.color;
  ctx.font = 'bold 15px sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText(w.name.toUpperCase(), W - 32, H - 50);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 20px sans-serif';
  const ammoText = player.reloadTimer > 0 ? 'RELOADING...' : `${player.ammo[player.weaponIdx]} / ${w.mag}`;
  ctx.fillText(ammoText, W - 32, H - 27);

  // Scoreboard
  ctx.fillStyle = 'rgba(15, 23, 42, 0.85)';
  ctx.fillRect(20, 20, 225, 40);
  ctx.fillStyle = '#facc15';
  ctx.font = 'bold 17px sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(`CRACKS: ${player.kills}   SCRAMBLED: ${player.deaths}`, 32, 46);

  // Minimap Radar
  const mapScale = 8;
  const mapX0 = W - MAP_SIZE * mapScale - 20;
  const mapY0 = 20;
  ctx.fillStyle = 'rgba(15, 23, 42, 0.88)';
  ctx.fillRect(mapX0 - 4, mapY0 - 4, MAP_SIZE * mapScale + 8, MAP_SIZE * mapScale + 8);

  for (let y = 0; y < MAP_SIZE; y++) {
    for (let x = 0; x < MAP_SIZE; x++) {
      if (WORLD_MAP[y][x] > 0) {
        ctx.fillStyle = '#64748b';
        ctx.fillRect(mapX0 + x * mapScale, mapY0 + y * mapScale, mapScale, mapScale);
      }
    }
  }

  for (const bot of bots) {
    if (bot.hp > 0) {
      ctx.fillStyle = bot.color;
      ctx.beginPath();
      ctx.arc(mapX0 + bot.x * mapScale, mapY0 + bot.y * mapScale, 3, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  ctx.fillStyle = '#facc15';
  ctx.beginPath();
  ctx.arc(mapX0 + player.x * mapScale, mapY0 + player.y * mapScale, 3.5, 0, Math.PI * 2);
  ctx.fill();
}

function loop(timestamp) {
  const dt = Math.min(0.05, (timestamp - lastTime) / 1000);
  lastTime = timestamp;

  if (isPlaying) {
    update(dt);
    render();
  }
  requestAnimationFrame(loop);
}

// Controls & Event Listeners
window.addEventListener('keydown', e => {
  keys[e.code] = true;
  if (e.code === 'Digit1') { player.weaponIdx = 0; player.reloadTimer = 0; }
  if (e.code === 'Digit2') { player.weaponIdx = 1; player.reloadTimer = 0; }
  if (e.code === 'Digit3') { player.weaponIdx = 2; player.reloadTimer = 0; }
  if (e.code === 'Digit4') { player.weaponIdx = 3; player.reloadTimer = 0; }
  if (e.code === 'Digit5') { player.weaponIdx = 4; player.reloadTimer = 0; }

  if (e.code === 'Space' && player.isGrounded) {
    player.vz = 1.15;
    player.isGrounded = false;
  }

  if (e.code === 'KeyR' && player.reloadTimer <= 0 && player.ammo[player.weaponIdx] < WEAPONS[player.weaponIdx].mag) {
    player.reloadTimer = WEAPONS[player.weaponIdx].reloadTime;
  }
});

window.addEventListener('keyup', e => {
  keys[e.code] = false;
});

canvas.addEventListener('mousedown', () => {
  isMouseDown = true;
  if (document.pointerLockElement !== canvas) {
    canvas.requestPointerLock();
  } else {
    shootWeapon();
  }
});

window.addEventListener('mouseup', () => {
  isMouseDown = false;
});

window.addEventListener('mousemove', e => {
  if (document.pointerLockElement === canvas) {
    const rotSpeed = -e.movementX * 0.0025;
    const oldDirX = player.dirX;
    player.dirX = player.dirX * Math.cos(rotSpeed) - player.dirY * Math.sin(rotSpeed);
    player.dirY = oldDirX * Math.sin(rotSpeed) + player.dirY * Math.cos(rotSpeed);

    const oldPlaneX = player.planeX;
    player.planeX = player.planeX * Math.cos(rotSpeed) - player.planeY * Math.sin(rotSpeed);
    player.planeY = oldPlaneX * Math.sin(rotSpeed) + player.planeY * Math.cos(rotSpeed);

    player.pitch = Math.max(-180, Math.min(180, player.pitch - e.movementY * 0.7));
  }
});

document.addEventListener('pointerlockchange', () => {
  isPlaying = document.pointerLockElement === canvas;
  overlay.style.display = isPlaying ? 'none' : 'flex';
  if (!isPlaying) isMouseDown = false;
});

startBtn.addEventListener('click', () => {
  if (bots.length === 0) initBots();
  canvas.requestPointerLock();
});

requestAnimationFrame(loop);
