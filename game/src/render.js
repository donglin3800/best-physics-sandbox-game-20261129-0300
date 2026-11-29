// TUMBLEYARD rendering: sky, hills, terrain, parts, toolbar preview and
// effects, all drawn on one canvas. Materials get their own look — wood
// grain, steel rivets, sagging rope — and sticks under strain glow from
// amber to red so the player can see a failure coming.

import { WORLD_W, WORLD_H } from './engine.js';
import { MATERIALS } from './materials.js';
import { GAP, STAR, SKY_LINE_Y, WATER_Y } from './presets.js';
import { drawParticles } from './particles.js';

function strainColor(strain, breakAt) {
  const t = Math.min(1, strain / breakAt);
  if (t < 0.45) return null;
  const r = 255;
  const g = Math.round(200 - 160 * t);
  return `rgba(${r},${g},40,${0.35 + 0.65 * t})`;
}

export function createScenery() {
  // Deterministic hills and clouds so the backdrop is stable.
  let seed = 1234567;
  const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
  const hillsFar = [];
  const hillsNear = [];
  for (let x = -40; x <= WORLD_W + 40; x += 80) {
    hillsFar.push({ x, y: 560 + rnd() * 50 });
    hillsNear.push({ x, y: 600 + rnd() * 40 });
  }
  const clouds = [];
  for (let i = 0; i < 7; i++) {
    clouds.push({ x: rnd() * WORLD_W, y: 40 + rnd() * 140, s: 0.6 + rnd() * 0.9, v: 4 + rnd() * 7 });
  }
  return { hillsFar, hillsNear, clouds, birds: [] };
}

export function drawGame(ctx, game) {
  const { world, particles, scenery, toolState, ui, time } = game;
  ctx.save();
  // Screen shake.
  if (world.shake > 0.01) {
    const m = world.shake * 9;
    ctx.translate((Math.random() - 0.5) * m, (Math.random() - 0.5) * m);
  }
  drawSky(ctx, scenery, time);
  drawTerrain(ctx, world, time);
  drawStarZone(ctx, time);
  drawSkyLine(ctx);
  drawSticks(ctx, world);
  drawPoints(ctx, world, time);
  drawParticles(ctx, particles);
  drawDragPreview(ctx, toolState);
  ctx.restore();
  drawHudHints(ctx, game);
}

function drawSky(ctx, scenery, time) {
  const grad = ctx.createLinearGradient(0, 0, 0, WORLD_H);
  grad.addColorStop(0, '#7ec0ee');
  grad.addColorStop(0.55, '#a8d8f0');
  grad.addColorStop(0.8, '#f6d9a0');
  grad.addColorStop(1, '#f2b880');
  ctx.fillStyle = grad;
  ctx.fillRect(-20, -20, WORLD_W + 40, WORLD_H + 40);
  // Sun.
  ctx.save();
  ctx.globalAlpha = 0.9;
  const sun = ctx.createRadialGradient(1080, 90, 8, 1080, 90, 90);
  sun.addColorStop(0, 'rgba(255,244,180,0.95)');
  sun.addColorStop(0.35, 'rgba(255,224,120,0.55)');
  sun.addColorStop(1, 'rgba(255,224,120,0)');
  ctx.fillStyle = sun;
  ctx.fillRect(960, -30, 240, 240);
  ctx.fillStyle = '#ffedb0';
  ctx.beginPath();
  ctx.arc(1080, 90, 34, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  // Clouds drift slowly.
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  for (const c of scenery.clouds) {
    const cx = ((c.x + time * c.v) % (WORLD_W + 240)) - 120;
    ctx.beginPath();
    ctx.ellipse(cx, c.y, 52 * c.s, 16 * c.s, 0, 0, Math.PI * 2);
    ctx.ellipse(cx + 30 * c.s, c.y + 5, 34 * c.s, 12 * c.s, 0, 0, Math.PI * 2);
    ctx.ellipse(cx - 32 * c.s, c.y + 6, 30 * c.s, 11 * c.s, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  // Hills.
  ctx.fillStyle = '#8fb573';
  ctx.beginPath();
  ctx.moveTo(-20, WORLD_H);
  for (const h of scenery.hillsFar) ctx.lineTo(h.x, h.y);
  ctx.lineTo(WORLD_W + 20, WORLD_H);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#6f9e5f';
  ctx.beginPath();
  ctx.moveTo(-20, WORLD_H);
  for (const h of scenery.hillsNear) ctx.lineTo(h.x, h.y);
  ctx.lineTo(WORLD_W + 20, WORLD_H);
  ctx.closePath();
  ctx.fill();
}

function drawTerrain(ctx, world, time) {
  // Dirt with a grassy top on each terrain segment.
  for (const seg of world.terrain) {
    const dx = seg.x2 - seg.x1, dy = seg.y2 - seg.y1;
    const len = Math.hypot(dx, dy);
    const nx = -dy / len, ny = dx / len;
    ctx.strokeStyle = '#7a5230';
    ctx.lineWidth = 26;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(seg.x1 + nx * 8, seg.y1 + ny * 8);
    ctx.lineTo(seg.x2 + nx * 8, seg.y2 + ny * 8);
    ctx.stroke();
    ctx.strokeStyle = '#5d9e4a';
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.moveTo(seg.x1, seg.y1);
    ctx.lineTo(seg.x2, seg.y2);
    ctx.stroke();
    ctx.strokeStyle = '#79b95f';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(seg.x1, seg.y1 - 3);
    ctx.lineTo(seg.x2, seg.y2 - 3);
    ctx.stroke();
  }
  // River at the bottom of the gap.
  const wave = (x) => WATER_Y + Math.sin(x * 0.05 + time * 2.2) * 3;
  ctx.fillStyle = 'rgba(64,140,200,0.85)';
  ctx.beginPath();
  ctx.moveTo(GAP.x1 + 20, WATER_Y);
  for (let x = GAP.x1 + 20; x <= GAP.x2 - 20; x += 8) ctx.lineTo(x, wave(x));
  ctx.lineTo(GAP.x2 - 20, WORLD_H + 20);
  ctx.lineTo(GAP.x1 + 20, WORLD_H + 20);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.35)';
  ctx.beginPath();
  ctx.moveTo(GAP.x1 + 20, wave(GAP.x1 + 20));
  for (let x = GAP.x1 + 20; x <= GAP.x2 - 20; x += 8) ctx.lineTo(x, wave(x) + 2);
  ctx.lineTo(GAP.x2 - 20, wave(GAP.x2 - 20));
  for (let x = GAP.x2 - 20; x >= GAP.x1 + 20; x -= 8) ctx.lineTo(x, wave(x) - 3);
  ctx.closePath();
  ctx.fill();
}

function drawStarZone(ctx, time) {
  const pulse = 1 + Math.sin(time * 3) * 0.06;
  ctx.save();
  ctx.translate(STAR.x, STAR.y);
  ctx.scale(pulse, pulse);
  ctx.strokeStyle = '#f2b705';
  ctx.lineWidth = 4;
  ctx.fillStyle = 'rgba(242,183,5,0.25)';
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const r = i % 2 === 0 ? STAR.r : STAR.r * 0.45;
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    const x = Math.cos(a) * r, y = Math.sin(a) * r;
    if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
  }
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.restore();
  ctx.fillStyle = '#8a6d00';
  ctx.font = 'bold 13px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('STAR', STAR.x, STAR.y + STAR.r + 18);
}

function drawSkyLine(ctx) {
  ctx.save();
  ctx.strokeStyle = 'rgba(255,255,255,0.65)';
  ctx.setLineDash([8, 8]);
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(0, SKY_LINE_Y);
  ctx.lineTo(WORLD_W, SKY_LINE_Y);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.fillStyle = 'rgba(255,255,255,0.9)';
  ctx.font = 'bold 12px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('SKY LINE — build above this', 12, SKY_LINE_Y - 8);
  ctx.restore();
}

function drawSticks(ctx, world) {
  for (const s of world.sticks) {
    if (s.dead) continue;
    const mat = MATERIALS[s.mat];
    const a = s.a, b = s.b;
    const w = s.mat === 'steel' ? 5 : s.mat === 'rope' ? 2.5 : 7;
    ctx.strokeStyle = mat.dark;
    ctx.lineWidth = w + 2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
    ctx.strokeStyle = mat.color;
    ctx.lineWidth = w;
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
    if (s.mat === 'wood') {
      ctx.strokeStyle = mat.light;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(a.x, a.y - 1.5);
      ctx.lineTo(b.x, b.y - 1.5);
      ctx.stroke();
    }
    if (s.mat === 'steel') {
      ctx.fillStyle = mat.light;
      ctx.beginPath();
      ctx.arc((a.x + b.x) / 2, (a.y + b.y) / 2, 2, 0, Math.PI * 2);
      ctx.fill();
    }
    const glow = strainColor(s.strain, mat.breakAt);
    if (glow) {
      ctx.strokeStyle = glow;
      ctx.lineWidth = w + 5;
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
    }
  }
}

function drawPoints(ctx, world, time) {
  // Balloons first (behind their strings' points), then bodies.
  for (const b of world.balloons) {
    if (b.dead) continue;
    const p = b.point;
    const bx = p.x, by = p.y - 58 - Math.sin(time * 1.7 + b.phase) * 4;
    ctx.strokeStyle = 'rgba(60,40,20,0.8)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(p.x, p.y);
    ctx.quadraticCurveTo(p.x + 8, (p.y + by) / 2, bx, by + 20);
    ctx.stroke();
    ctx.fillStyle = b.hue;
    ctx.beginPath();
    ctx.ellipse(bx, by, 22, 26, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.45)';
    ctx.beginPath();
    ctx.ellipse(bx - 8, by - 10, 6, 9, -0.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = b.hue;
    ctx.beginPath();
    ctx.moveTo(bx - 8, by + 24);
    ctx.lineTo(bx + 8, by + 24);
    ctx.lineTo(bx, by + 32);
    ctx.closePath();
    ctx.fill();
  }
  for (const p of world.points) {
    if (p.dead) continue;
    if (p.kind === 'ball') {
      ctx.fillStyle = p.color || '#e4572e';
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.4)';
      ctx.beginPath();
      ctx.arc(p.x - p.r * 0.3, p.y - p.r * 0.35, p.r * 0.3, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(0,0,0,0.25)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.stroke();
    } else if (p.kind === 'wheel' || p.kind === 'rim') {
      if (p.kind === 'rim') {
        ctx.fillStyle = '#33383f';
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#565e68';
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r * 0.45, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (p.kind === 'tnt') {
      ctx.fillStyle = '#c0392b';
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#7d1f16';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = '#fff';
      ctx.font = 'bold 10px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('TNT', p.x, p.y + 3);
    } else if (p.kind === 'joint' && p.pin) {
      ctx.fillStyle = '#2e86e4';
      ctx.beginPath();
      ctx.arc(p.x, p.y, 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#fff';
      ctx.beginPath();
      ctx.arc(p.x, p.y, 2, 0, Math.PI * 2);
      ctx.fill();
    } else if (p.kind === 'joint') {
      ctx.fillStyle = 'rgba(90,60,30,0.85)';
      ctx.beginPath();
      ctx.arc(p.x, p.y, 3.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  // Wheel hubs on top of spokes.
  for (const w of world.wheels || []) {
    if (w.dead) continue;
    ctx.fillStyle = '#e8b64c';
    ctx.beginPath();
    ctx.arc(w.center.x, w.center.y, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#8a6d00';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(w.center.x, w.center.y, 6, 0, Math.PI * 2);
    ctx.stroke();
  }
  // Lit fuses spark.
  for (const t of world.tnts) {
    if (t.dead || t.fuse <= 0) continue;
    ctx.fillStyle = '#ffd94d';
    ctx.beginPath();
    ctx.arc(t.p.x + 10, t.p.y - 14, 3 + Math.random() * 3, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawDragPreview(ctx, toolState) {
  if (!toolState || !toolState.dragStart) return;
  const s = toolState.dragStart;
  const m = toolState.mouse;
  ctx.save();
  ctx.strokeStyle = toolState.tool === 'rope' ? '#a98a56' : toolState.tool === 'steel' ? '#8d99a8' : '#b07a3e';
  ctx.lineWidth = toolState.tool === 'rope' ? 2.5 : 7;
  ctx.setLineDash([10, 6]);
  ctx.beginPath();
  ctx.moveTo(s.x, s.y);
  ctx.lineTo(m.x, m.y);
  ctx.stroke();
  ctx.setLineDash([]);
  const len = Math.hypot(m.x - s.x, m.y - s.y);
  ctx.fillStyle = 'rgba(0,0,0,0.65)';
  ctx.font = 'bold 13px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(`${Math.round(len)} px`, m.x + 12, m.y - 10);
  ctx.restore();
}

function drawHudHints(ctx, game) {
  const { toolState } = game;
  if (!toolState) return;
  const tool = TOOLS_HINT[toolState.tool];
  ctx.save();
  ctx.fillStyle = 'rgba(20,30,44,0.72)';
  const w = 420;
  ctx.beginPath();
  ctx.roundRect(12, WORLD_H - 40, w, 28, 8);
  ctx.fill();
  ctx.fillStyle = '#fff';
  ctx.font = '13px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(tool || '', 22, WORLD_H - 22);
  ctx.restore();
}

const TOOLS_HINT = {
  beam: 'Wood beam — drag between two points',
  steel: 'Steel beam — drag between two points',
  rope: 'Rope — drag to string it',
  wheel: 'Wheel — click to place a motor wheel',
  balloon: 'Balloon — click near a joint to tie it on',
  ball: 'Ball — click to drop one',
  crate: 'Crate — click to drop one',
  pin: 'Pin — click a joint to pin / unpin it',
  grab: 'Grab — drag parts around, fling them',
  tnt: 'TNT — click to place, click a barrel to light it',
  eraser: 'Eraser — click or drag to delete',
};
