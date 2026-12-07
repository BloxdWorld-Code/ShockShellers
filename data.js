// 16x16 3D Arena Map (1 = Brick Wall, 2 = Ammo Crate, 3 = Hazard Pillar)
const MAP_SIZE = 16;
const WORLD_MAP = [,
 ,
 ,
 ,
 ,
 ,
 ,
 ,
 ,
 ,
 ,
 ,
 ,
 ,
 ,
  [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1]
];

// 5 Unique ShellShockers-Inspired Weapons
const WEAPONS = [
  {
    name: '1. EggK-47 (Assault)',
    dmg: 22,
    pellets: 1,
    rate: 0.13,
    mag: 30,
    reloadTime: 1.3,
    spread: 0.025,
    auto: true,
    color: '#f59e0b',
    barrelLen: 60
  },
  {
    name: '2. Scrambler (Shotgun)',
    dmg: 16,
    pellets: 7,
    rate: 0.75,
    mag: 8,
    reloadTime: 1.6,
    spread: 0.13,
    auto: false,
    color: '#ef4444',
    barrelLen: 45
  },
  {
    name: '3. Crackshot (Sniper)',
    dmg: 95,
    pellets: 1,
    rate: 0.95,
    mag: 5,
    reloadTime: 1.9,
    spread: 0.002,
    auto: false,
    color: '#38bdf8',
    barrelLen: 85
  },
  {
    name: '4. Whipper (SMG)',
    dmg: 14,
    pellets: 1,
    rate: 0.075,
    mag: 42,
    reloadTime: 1.2,
    spread: 0.055,
    auto: true,
    color: '#a855f7',
    barrelLen: 38
  },
  {
    name: '5. Cluck-9 (Pistol)',
    dmg: 32,
    pellets: 1,
    rate: 0.24,
    mag: 14,
    reloadTime: 1.0,
    spread: 0.015,
    auto: false,
    color: '#22c55e',
    barrelLen: 32
  }
];

const BOT_NAMES = ['Scrambler', 'YolkLord', 'HardBoiled', 'Omelette', 'SunnySide'];
const BOT_COLORS = ['#ef4444', '#3b82f6', '#10b981', '#a855f7', '#ec4899'];

// Procedural 64x64 3D Wall Textures
const TEX_SIZE = 64;
const textures = {};

function generateTextures() {
  for (let id = 1; id <= 3; id++) {
    const tCanvas = document.createElement('canvas');
    tCanvas.width = TEX_SIZE;
    tCanvas.height = TEX_SIZE;
    const tCtx = tCanvas.getContext('2d');

    if (id === 1) {
      tCtx.fillStyle = '#475569';
      tCtx.fillRect(0, 0, TEX_SIZE, TEX_SIZE);
      tCtx.fillStyle = '#334155';
      for (let y = 0; y < TEX_SIZE; y += 16) {
        const offset = (y / 16) % 2 === 0 ? 0 : 16;
        for (let x = -16; x < TEX_SIZE; x += 32) {
          tCtx.fillRect(x + offset + 1, y + 1, 30, 14);
        }
      }
    } else if (id === 2) {
      tCtx.fillStyle = '#b45309';
      tCtx.fillRect(0, 0, TEX_SIZE, TEX_SIZE);
      tCtx.strokeStyle = '#78350f';
      tCtx.lineWidth = 6;
      tCtx.strokeRect(3, 3, TEX_SIZE - 6, TEX_SIZE - 6);
      tCtx.beginPath();
      tCtx.moveTo(0, 0);
      tCtx.lineTo(TEX_SIZE, TEX_SIZE);
      tCtx.stroke();
    } else if (id === 3) {
      tCtx.fillStyle = '#1e293b';
      tCtx.fillRect(0, 0, TEX_SIZE, TEX_SIZE);
      tCtx.fillStyle = '#eab308';
      tCtx.fillRect(0, 48, TEX_SIZE, 16);
      tCtx.fillStyle = '#0f172a';
      for (let x = -16; x < TEX_SIZE; x += 16) {
        tCtx.beginPath();
        tCtx.moveTo(x, 64);
        tCtx.lineTo(x + 8, 48);
        tCtx.lineTo(x + 16, 48);
        tCtx.lineTo(x + 8, 64);
        tCtx.fill();
      }
    }
    textures[id] = tCanvas;
  }
}
