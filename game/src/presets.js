// TUMBLEYARD world: the terrain, the three goals, and the demo scenes
// that load from the welcome overlay or from ?shot= links.
//
// The yard is a valley with a gap in the middle: a cliff on the left, a
// mesa on the right, and a river at the bottom of the gap. The star hangs
// high on the right, the sky line marks the tower goal's height.

import { WORLD_W, WORLD_H, addPoint, addStick } from './engine.js';
import { buildBeam, buildRope, buildWheel, buildBall, buildCrate, buildBalloon, buildTNT, buildTruck } from './materials.js';

export const GAP = { x1: 560, x2: 760, floorY: 640 };
export const STAR = { x: 1170, y: 110, r: 46 };
export const SKY_LINE_Y = 210;
export const WATER_Y = 690;

export function buildTerrain(world) {
  world.terrain = [
    // Left cliff top. Nothing legitimately lives below these stretches,
    // so a point found more than its radius underneath has tunneled.
    { x1: -40, y1: 640, x2: GAP.x1, y2: 640, solid: true },
    // Left cliff face down to the river.
    { x1: GAP.x1, y1: 640, x2: GAP.x1 + 26, y2: 700 },
    // River bed.
    { x1: GAP.x1 + 26, y1: 700, x2: GAP.x2 - 26, y2: 700, solid: true },
    // Right cliff face up.
    { x1: GAP.x2 - 26, y1: 700, x2: GAP.x2, y2: 640 },
    // Right mesa top.
    { x1: GAP.x2, y1: 640, x2: WORLD_W + 40, y2: 640, solid: true },
    // A high ledge on the far right for the star goal. Open air below it,
    // so it is not solid: balls may rest on the mesa underneath.
    { x1: 1080, y1: 470, x2: WORLD_W + 40, y2: 470 },
  ];
}

export const GOALS = [
  {
    id: 'bridge',
    name: 'Span the Gap',
    hint: 'Build a bridge, then drive the truck across it.',
    done: false,
  },
  {
    id: 'star',
    name: 'Touch the Star',
    hint: 'Get any ball, crate or wheel into the golden star.',
    done: false,
  },
  {
    id: 'tower',
    name: 'Sky Tower',
    hint: 'Build above the sky line, then survive a quake.',
    done: false,
  },
];

export function resetGoals(goals) {
  for (const g of goals) g.done = false;
}

// The truck counts as "across" when its chassis centre passes the mesa.
export function checkGoals(world, goals, state) {
  for (const g of goals) {
    if (g.done) continue;
    if (g.id === 'bridge') {
      for (const p of world.points) {
        if (!p.dead && p.kind === 'crate' && p.x > 1150 && p.y < 660 && p.truck) {
          g.done = true;
          state.onGoal(g);
        }
      }
    } else if (g.id === 'star') {
      for (const p of world.points) {
        if (p.dead || p.kind === 'joint') continue;
        const dx = p.x - STAR.x, dy = p.y - STAR.y;
        if (dx * dx + dy * dy < STAR.r * STAR.r) {
          g.done = true;
          state.onGoal(g);
        }
      }
    } else if (g.id === 'tower') {
      if (state.quakeJustEnded) {
        for (const p of world.points) {
          if (!p.dead && p.user && p.y < SKY_LINE_Y && p.x > 60 && p.x < 1220) {
            g.done = true;
            state.onGoal(g);
            break;
          }
        }
      }
    }
  }
}

// ---- demo scenes -----------------------------------------------------------

function trussBridge(world, x1, x2, y, material = 'wood') {
  // Deck plus a triangular truss BELOW it: the classic deck-truss look.
  // The triangles must hang below the deck, not rise above it — a
  // through-truss's top chord would stand in the truck's lane (the
  // chassis occupies y 577-605 over a deck at 636) and pitch the truck
  // onto its nose as it drove in.
  const deck = buildBeam(world, x1, y, x2, y, material);
  const top = [];
  const n = 5;
  for (let i = 0; i <= n; i++) {
    const x = x1 + ((x2 - x1) * i) / n;
    // The chord's ends ARE the deck's ends: a second point at the same
    // spot would make a zero-length stick, whose strain divides by zero
    // and snaps on the first frame (the mystery breaks: 1 in every run).
    if (i === 0) { top.push(deck[0]); continue; }
    if (i === n) { top.push(deck[deck.length - 1]); continue; }
    top.push(addPoint(world, x, y + 52, { r: 3, invMass: 1, kind: 'joint' }));
  }
  for (let i = 0; i < n; i++) {
    addStick(world, top[i], top[i + 1], material);
    const k = deck[Math.round((deck.length - 1) * (i / n))];
    if (top[i] !== k) addStick(world, top[i], k, material);
    if (top[i + 1] !== k) addStick(world, top[i + 1], k, material);
  }
  return deck;
}

export function craneWithWreckingBall(world) {
  // A crane arm at the far left, a rope, and a heavy ball. The ball hangs
  // straight below the tip so it swings gently; its arc reaches over the
  // bridge's left end, where it can smash into a weak build. The crane
  // stands behind the truck's start, so its beams never cross the lane:
  // a truck driving into a pinned steel beam pitches onto its nose.
  const base = addPoint(world, 30, 640, { r: 4, pin: true, invMass: 0, kind: 'joint', user: false });
  const tip = addPoint(world, 270, 200, { r: 4, pin: true, invMass: 0, kind: 'joint', user: false });
  const mid = addPoint(world, 150, 380, { r: 3, pin: true, invMass: 0, kind: 'joint', user: false });
  for (const p of [base, tip, mid]) p.preset = true;
  addStick(world, base, tip, 'steel');
  addStick(world, base, mid, 'steel');
  addStick(world, mid, tip, 'steel');
  const ball = buildBall(world, 270, 390, 2);
  // The rope ends at the top of the ball and is tied to it with a V sling,
  // two links sharing the load, so the ball hangs from the rope instead of
  // shoving its last link aside or snapping a single tie.
  // The rope starts one link below the tip, so its tie to the tip has a
  // real length; a tie between two points in the same spot has rest 0 and
  // its strain divides by zero.
  const ropePts = buildRope(world, 270, 218, ball.x, ball.y - ball.r);
  // Tie the rope's top link to the crane tip, or the whole rope falls.
  addStick(world, tip, ropePts[0], 'rope');
  addStick(world, ropePts[ropePts.length - 1], ball, 'rope');
  addStick(world, ropePts[ropePts.length - 2], ball, 'rope');
  ball.px = ball.x + 2; // a gentle push, so the ball swings instead of flying off
  return { tip, ball };
}

export function loadPreset(world, name, state) {
  clearBuilt(world);
  resetGoals(state.goals);
  state.truck = null;
  state.wreckingBall = null;
  if (name === 'bridge') {
    trussBridge(world, 520, 800, 636, 'wood');
    // Loose props sit on the high ledge, not in the truck's lane: a wheel
    // riding up onto a ball or a crate pitches the truck onto its nose.
    buildCrate(world, 1240, 440, 36);
    buildBall(world, 1120, 440, 1);
    buildBall(world, 1180, 440, 0);
    state.wreckingBall = craneWithWreckingBall(world);
    state.truck = buildTruck(world, 120, 591);
    state.truck.corners.forEach((p) => { p.truck = true; });
  } else if (name === 'rig') {
    // A balloon-lifted crate, sailing for the star. A plain crate, not a
    // wheeled cart: wheels hung from single sticks swing like pendulums,
    // rock the load, and pump into a runaway sideways drift off the world.
    const cart = buildCrate(world, 300, 420, 40);
    buildBalloon(world, cart[0]);
    buildBalloon(world, cart[1]);
    // Loose props sit on the high ledge, not in the truck's lane.
    buildBall(world, 1120, 440, 1);
    buildBall(world, 1180, 440, 0);
    trussBridge(world, 520, 800, 636, 'steel');
    state.truck = buildTruck(world, 120, 591);
    state.truck.corners.forEach((p) => { p.truck = true; });
  } else if (name === 'tower') {
    // A tall wooden tower on the mesa, mid-quake.
    let x = 900;
    let prevTop = null;
    for (let level = 0; level < 7; level++) {
      const y = 636 - level * 56;
      const a = addPoint(world, x, y, { r: 3, invMass: 1, kind: 'joint' });
      const b = addPoint(world, x + 64, y, { r: 3, invMass: 1, kind: 'joint' });
      if (prevTop) {
        addStick(world, prevTop[0], a, 'wood');
        addStick(world, prevTop[1], b, 'wood');
        addStick(world, prevTop[0], b, 'wood');
        addStick(world, prevTop[1], a, 'wood');
      }
      addStick(world, a, b, 'wood');
      prevTop = [a, b];
    }
    buildBall(world, 700, 500, 1);
    buildCrate(world, 1060, 600, 36);
    buildTNT(world, 820, 610);
    state.wreckingBall = craneWithWreckingBall(world);
    world.quake = 2.5;
  }
  // 'empty' loads nothing.
}

export function clearBuilt(world) {
  for (const p of world.points) {
    if (p.user || p.preset) p.dead = true;
  }
  for (const s of world.sticks) {
    if (s.a.user || s.b.user || s.a.preset || s.b.preset) s.dead = true;
  }
  for (const b of world.balloons) b.dead = true;
  for (const t of world.tnts) t.dead = true;
  world.wheels = (world.wheels || []).filter((w) => !w.center.user);
  for (const w of world.wheels || []) {
    if (w.center.user) w.dead = true;
  }
  world.points = world.points.filter((p) => !p.dead);
  world.sticks = world.sticks.filter((s) => !s.dead && !s.a.dead && !s.b.dead);
  world.balloons = world.balloons.filter((b) => !b.dead);
  world.tnts = world.tnts.filter((t) => !t.dead);
}
