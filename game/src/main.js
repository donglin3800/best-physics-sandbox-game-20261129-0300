// TUMBLEYARD main: boot, game loop, state and the scripted scenes the
// screenshots use (?shot=bridge|rig|tower|cover loads a demo, runs it, and
// ?pauseat=N freezes it N seconds in for a clean capture).

import { WORLD_W, WORLD_H, createWorld, stepWorld, countParts } from './engine.js';
import { buildTerrain, GOALS, checkGoals, loadPreset, clearBuilt, resetGoals, STAR, craneWithWreckingBall } from './presets.js';
import { buildTruck, buildBalloon, buildBall } from './materials.js';
import { createToolState, pointerDown, pointerMove, pointerUp, snapshotWorld, restoreWorld, setTool } from './tools.js';
import { createScenery, drawGame } from './render.js';
import { createParticles, spawnDust, spawnChips, spawnExplosion, spawnSplash, spawnConfetti, spawnSparkle, updateParticles } from './particles.js';
import { createAudio, ensureAudio, sfx } from './audio.js';
import { buildToolbar, buildGoalsPanel, refreshGoals, showBanner, updateStats, setPaused, bindControls } from './ui.js';

const params = new URLSearchParams(location.search);
const SHOT = params.get('shot');
const PAUSE_AT = parseFloat(params.get('pauseat') || '0');

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');

const world = createWorld();
buildTerrain(world);
const particles = createParticles();
const audio = createAudio();

const game = {
  world,
  particles,
  audio,
  sfx,
  scenery: createScenery(),
  goals: GOALS.map((g) => ({ ...g })),
  toolState: null,
  time: 0,
  paused: false,
  speed: 1,
  motorsOn: true,
  fps: 60,
  truck: null,
  wreckingBall: null,
  quakeJustEnded: false,
  undoStack: [],
  countParts: () => countParts(world),
  ensureAudio: () => ensureAudio(audio),
  doUndo,
  doClear,
  spawnTruck,
  spawnWreckingBall,
  fireQuake,
  fireGust,
  detonateAll,
  loadDemo,
};

game.toolState = createToolState(world, {
  pushUndo: () => {
    game.undoStack.push(snapshotWorld(world));
    if (game.undoStack.length > 30) game.undoStack.shift();
  },
  onBuild: () => {},
  onErase: () => {},
});

// Test hook: lets scripted playtests inspect the live world.
window.__tumbleyard = game;

// Engine hooks: effects and sound for breaks, explosions and splashes.
world.onBreak = (stick) => {
  const x = (stick.a.x + stick.b.x) / 2;
  const y = (stick.a.y + stick.b.y) / 2;
  spawnChips(particles, x, y, '#b07a3e', 7);
  spawnDust(particles, x, y, 4);
  sfx.snap(audio);
};
world.onExplode = (x, y) => {
  spawnExplosion(particles, x, y);
  sfx.boom(audio);
};
world.onSplash = (p) => {
  spawnSplash(particles, p.x, 690);
  sfx.splash(audio);
};

function doUndo() {
  const snap = game.undoStack.pop();
  if (!snap) return;
  restoreWorld(world, snap);
  game.truck = null;
  refreshGoals(game);
}

function doClear() {
  game.undoStack.push(snapshotWorld(world));
  clearBuilt(world);
  resetGoals(game.goals);
  game.truck = null;
  refreshGoals(game);
}

function spawnTruck() {
  if (game.truck) return;
  const truck = buildTruck(world, 120, 591);
  truck.corners.forEach((p) => { p.truck = true; });
  game.truck = truck;
  sfx.click(audio);
}

function spawnWreckingBall() {
  game.wreckingBall = craneWithWreckingBall(world);
  sfx.click(audio);
}

function fireQuake() {
  world.quake = 2.5;
  sfx.thud(audio, 0.8);
}

function fireGust() {
  world.gust = 1.6;
  sfx.click(audio);
}

function detonateAll() {
  for (const t of world.tnts) if (!t.dead && t.fuse <= 0) t.fuse = 0.05;
}

function loadDemo(name) {
  game.undoStack.push(snapshotWorld(world));
  loadPreset(world, name, game);
  game.truck = null;
  refreshGoals(game);
}

function onGoal(g) {
  sfx.chime(audio);
  spawnConfetti(particles, STAR.x, STAR.y, 50);
  showBanner(game, `Goal complete: ${g.name}!`, g.hint);
  refreshGoals(game);
  if (game.goals.every((x) => x.done)) {
    setTimeout(() => showBanner(game, '🏆 Master Builder!', 'All three goals complete. The yard is yours.'), 1200);
    spawnConfetti(particles, WORLD_W / 2, 200, 120);
  }
}

// ---- pointer ---------------------------------------------------------------

function toWorld(e) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: ((e.clientX - rect.left) / rect.width) * WORLD_W,
    y: ((e.clientY - rect.top) / rect.height) * WORLD_H,
  };
}

canvas.addEventListener('pointerdown', (e) => {
  ensureAudio(audio);
  canvas.setPointerCapture(e.pointerId);
  const p = toWorld(e);
  pointerDown(game.toolState, p.x, p.y);
});
canvas.addEventListener('pointermove', (e) => {
  const p = toWorld(e);
  pointerMove(game.toolState, p.x, p.y);
});
canvas.addEventListener('pointerup', (e) => {
  const p = toWorld(e);
  pointerUp(game.toolState, p.x, p.y);
});

// ---- loop ------------------------------------------------------------------

let last = performance.now();
let acc = 0;
const STEP = 1 / 60;
let fpsEma = 60;

function frame(now) {
  requestAnimationFrame(frame);
  const dtReal = Math.min(0.05, (now - last) / 1000);
  last = now;
  fpsEma = fpsEma * 0.95 + (1 / Math.max(dtReal, 0.001)) * 0.05;
  game.fps = Math.round(fpsEma);
  game.time += dtReal;

  // Scripted screenshot mode: freeze at a dramatic instant.
  if (PAUSE_AT > 0 && !game.paused && game.time >= PAUSE_AT) {
    setPaused(game, true);
  }

  if (!game.paused) {
    acc += dtReal * game.speed;
    let n = 0;
    while (acc >= STEP && n < 4) {
      const wasQuake = world.quake > 0;
      stepWorld(world, STEP);
      if (wasQuake && world.quake <= 0) game.quakeJustEnded = true;
      checkGoals(world, game.goals, { ...game, onGoal, quakeJustEnded: game.quakeJustEnded });
      game.quakeJustEnded = false;
      acc -= STEP;
      n++;
    }
    if (n === 4) acc = 0;
    updateParticles(particles, dtReal * game.speed);
    // Truck housekeeping: it drove off or drowned.
    if (game.truck) {
      const xs = game.truck.corners.map((p) => p.x);
      const ys = game.truck.corners.map((p) => p.y);
      const cx = xs.reduce((a, b) => a + b, 0) / xs.length;
      const cy = ys.reduce((a, b) => a + b, 0) / ys.length;
      if (cx > WORLD_W + 60 || cy > 760 || game.truck.corners.every((p) => p.dead)) {
        game.truck = null;
      }
    }
    // A sparkle now and then over the star, to draw the eye.
    if (Math.random() < dtReal * 2) spawnSparkle(particles, STAR.x, STAR.y);
  }

  ctx.clearRect(0, 0, WORLD_W, WORLD_H);
  drawGame(ctx, game);
  updateStats(game);
}

// ---- boot ------------------------------------------------------------------

buildToolbar(game);
buildGoalsPanel(game);
bindControls(game);
setPaused(game, false);

// Scripted scenes for screenshots: ?shot=cover is the dramatic bridge
// collapse, ?shot=bridge the truss mid-crossing, ?shot=rig the balloon
// cart, ?shot=tower the quake.
if (SHOT) {
  document.getElementById('overlay').classList.add('hidden');
  const scene = SHOT === 'cover' ? 'bridge' : SHOT;
  loadDemo(scene);
  if (SHOT === 'cover') {
    // The truck is already rolling; nudge the wrecking ball into its swing.
    setTimeout(() => { if (game.wreckingBall) game.wreckingBall.ball.px += 4; }, 400);
  }
  if (SHOT === 'tower') {
    setTimeout(() => { world.quake = 2.5; }, 600);
  }
} else {
  loadDemo('bridge');
}

requestAnimationFrame(frame);
