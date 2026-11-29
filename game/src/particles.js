// TUMBLEYARD particles: dust, wood chips, splashes, explosion fire and
// goal confetti. Purely visual, spawned by the engine's break/explode
// hooks and by impacts the game loop notices.

export function createParticles() {
  return { list: [] };
}

function push(ps, p) {
  if (ps.list.length > 420) ps.list.shift();
  ps.list.push(p);
}

export function spawnDust(ps, x, y, n = 6) {
  for (let i = 0; i < n; i++) {
    push(ps, {
      kind: 'dust',
      x: x + (Math.random() - 0.5) * 14,
      y: y + (Math.random() - 0.5) * 8,
      vx: (Math.random() - 0.5) * 60,
      vy: -Math.random() * 50 - 10,
      life: 0.5 + Math.random() * 0.5,
      max: 1,
      size: 3 + Math.random() * 5,
    });
  }
}

export function spawnChips(ps, x, y, color, n = 8) {
  for (let i = 0; i < n; i++) {
    push(ps, {
      kind: 'chip',
      x, y,
      vx: (Math.random() - 0.5) * 260,
      vy: -Math.random() * 220 - 20,
      rot: Math.random() * Math.PI,
      vr: (Math.random() - 0.5) * 12,
      life: 0.7 + Math.random() * 0.6,
      max: 1.3,
      size: 3 + Math.random() * 4,
      color,
    });
  }
}

export function spawnExplosion(ps, x, y) {
  for (let i = 0; i < 26; i++) {
    const a = Math.random() * Math.PI * 2;
    const sp = 60 + Math.random() * 320;
    push(ps, {
      kind: 'fire',
      x, y,
      vx: Math.cos(a) * sp,
      vy: Math.sin(a) * sp - 60,
      life: 0.4 + Math.random() * 0.5,
      max: 0.9,
      size: 6 + Math.random() * 12,
      color: ['#ffdd55', '#ff9933', '#ff5522'][i % 3],
    });
  }
  for (let i = 0; i < 12; i++) {
    push(ps, {
      kind: 'smoke',
      x: x + (Math.random() - 0.5) * 30,
      y: y + (Math.random() - 0.5) * 30,
      vx: (Math.random() - 0.5) * 40,
      vy: -30 - Math.random() * 40,
      life: 1 + Math.random(),
      max: 2,
      size: 10 + Math.random() * 14,
    });
  }
}

export function spawnSplash(ps, x, y) {
  for (let i = 0; i < 10; i++) {
    push(ps, {
      kind: 'drop',
      x: x + (Math.random() - 0.5) * 16,
      y,
      vx: (Math.random() - 0.5) * 160,
      vy: -120 - Math.random() * 160,
      life: 0.5 + Math.random() * 0.4,
      max: 0.9,
      size: 2 + Math.random() * 3,
      color: '#7ec8f2',
    });
  }
}

export function spawnConfetti(ps, x, y, n = 60) {
  const colors = ['#e4572e', '#f2b705', '#2e86e4', '#7ec850', '#e56b9b', '#9b5de5'];
  for (let i = 0; i < n; i++) {
    push(ps, {
      kind: 'confetti',
      x: x + (Math.random() - 0.5) * 200,
      y: y - Math.random() * 60,
      vx: (Math.random() - 0.5) * 120,
      vy: -40 - Math.random() * 160,
      rot: Math.random() * Math.PI,
      vr: (Math.random() - 0.5) * 10,
      life: 1.6 + Math.random(),
      max: 2.6,
      size: 4 + Math.random() * 4,
      color: colors[i % colors.length],
    });
  }
}

export function spawnSparkle(ps, x, y) {
  push(ps, {
    kind: 'sparkle',
    x: x + (Math.random() - 0.5) * 40,
    y: y + (Math.random() - 0.5) * 40,
    vx: 0, vy: -12,
    life: 0.6, max: 0.6,
    size: 2 + Math.random() * 3,
    color: '#ffe066',
  });
}

export function updateParticles(ps, dt) {
  for (const p of ps.list) {
    p.life -= dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    if (p.kind === 'chip' || p.kind === 'confetti') {
      p.vy += 500 * dt;
      p.rot += p.vr * dt;
    } else if (p.kind === 'fire') {
      p.vy += 140 * dt;
      p.vx *= 0.985;
    } else if (p.kind === 'drop') {
      p.vy += 900 * dt;
    } else if (p.kind === 'dust' || p.kind === 'smoke') {
      p.vy -= 12 * dt;
      p.size += 6 * dt;
    }
  }
  ps.list = ps.list.filter((p) => p.life > 0);
}

export function drawParticles(ctx, ps) {
  for (const p of ps.list) {
    const a = Math.max(0, Math.min(1, p.life / p.max));
    if (p.kind === 'chip' || p.kind === 'confetti') {
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot);
      ctx.globalAlpha = a;
      ctx.fillStyle = p.color;
      ctx.fillRect(-p.size / 2, -p.size / 4, p.size, p.size / 2);
      ctx.restore();
    } else if (p.kind === 'dust' || p.kind === 'smoke') {
      ctx.globalAlpha = a * 0.5;
      ctx.fillStyle = p.kind === 'dust' ? '#cbb693' : '#8b8f98';
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.fill();
    } else if (p.kind === 'fire') {
      ctx.globalAlpha = a;
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size * a, 0, Math.PI * 2);
      ctx.fill();
    } else if (p.kind === 'drop' || p.kind === 'sparkle') {
      ctx.globalAlpha = a;
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.globalAlpha = 1;
}
