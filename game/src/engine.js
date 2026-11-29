// TUMBLEYARD physics core: a small verlet point-and-stick engine.
//
// Points carry position and previous position; sticks hold pairs of points
// at a rest length. Each step integrates gravity, wind, balloon lift and
// motor torque, then relaxes the sticks several times and resolves circle
// collisions against the terrain segments and each other. Sticks measure
// their strain every step; over their material's limit they snap, which is
// what makes a bridge sag, groan and finally give way.

import { MATERIALS } from './materials.js';

export const WORLD_W = 1280;
export const WORLD_H = 720;

let nextId = 1;

export function createWorld() {
  return {
    points: [],
    sticks: [],
    balloons: [],
    tnts: [],
    terrain: [],
    particles: null, // set by the game (particles.js) so the engine can spawn debris
    audio: null, // set by the game (audio.js) so the engine can play snaps and thuds
    gravity: 900,
    wind: 0,
    time: 0,
    shake: 0, // screen-shake energy, decays each frame
    quake: 0, // seconds of earthquake remaining
    gust: 0, // seconds of wind gust remaining
    stats: { breaks: 0, impacts: 0 },
    onBreak: null, // (stick, point) => void, set by the game for effects
    onGoalCheck: null,
  };
}

export function addPoint(world, x, y, opts = {}) {
  const p = {
    id: nextId++,
    x, y, px: x, py: y,
    pin: !!opts.pin,
    r: opts.r ?? 3,
    invMass: opts.invMass ?? 1,
    kind: opts.kind ?? 'joint', // joint | ball | wheel | crate | tnt | rim
    user: opts.user !== false, // player-built, counts toward goals and clear
    dead: false,
  };
  world.points.push(p);
  return p;
}

export function addStick(world, a, b, matName) {
  const mat = MATERIALS[matName] || MATERIALS.wood;
  const rest = Math.hypot(a.x - b.x, a.y - b.y);
  // A zero-length stick is degenerate: its strain divides by its rest
  // length, so it snaps on the first frame. Refuse it instead.
  if (a === b || rest < 0.5) return null;
  const s = {
    id: nextId++,
    a, b, rest,
    mat: matName,
    strain: 0,
    overFrames: 0,
    dead: false,
  };
  world.sticks.push(s);
  return s;
}

export function removePoint(world, p) {
  p.dead = true;
  for (const s of world.sticks) {
    if (s.a === p || s.b === p) s.dead = true;
  }
  for (const b of world.balloons) {
    if (b.point === p) b.dead = true;
  }
}

export function removeNear(world, x, y, radius) {
  let removed = 0;
  for (const p of world.points) {
    if (p.dead || !p.user) continue;
    const dx = p.x - x, dy = p.y - y;
    if (dx * dx + dy * dy < radius * radius) {
      removePoint(world, p);
      removed++;
    }
  }
  for (const t of world.tnts) {
    if (!t.dead && Math.hypot(t.p.x - x, t.p.y - y) < radius + 8) {
      t.dead = true;
      t.p.dead = true;
      removed++;
    }
  }
  sweep(world);
  return removed;
}

export function sweep(world) {
  world.points = world.points.filter((p) => !p.dead);
  world.sticks = world.sticks.filter((s) => !s.dead && !s.a.dead && !s.b.dead);
  world.balloons = world.balloons.filter((b) => !b.dead && !b.point.dead);
  world.tnts = world.tnts.filter((t) => !t.dead && !t.p.dead);
}

// ---- collisions -----------------------------------------------------------

function collidePointSegment(p, seg) {
  const { x1, y1, x2, y2 } = seg;
  const dx = x2 - x1, dy = y2 - y1;
  const len2 = dx * dx + dy * dy;
  let t = len2 === 0 ? 0 : ((p.x - x1) * dx + (p.y - y1) * dy) / len2;
  t = Math.max(0, Math.min(1, t));
  const cx = x1 + dx * t, cy = y1 + dy * t;
  let ox = p.x - cx, oy = p.y - cy;
  let d = Math.hypot(ox, oy);
  // Tunneling: a point pressed through a flat stretch (a heavy wheel, a
  // hard landing) can end up more than its own radius below the line, where
  // the distance check above stops seeing it and it sinks for good. Under
  // a solid stretch nothing lives below, so put it back on top whenever it
  // is found underneath, however it got there. Under an open ledge, only
  // catch it when it crossed the line this step, so balls resting below the
  // ledge are left alone.
  const crossed = p.py < cy + p.r;
  if (d >= p.r && Math.abs(dy) < Math.abs(dx) * 0.25 && t > 0 && t < 1
      && p.y > cy + p.r && (seg.solid || crossed)) {
    const shift = (cy - p.r) - p.y;
    p.y += shift;
    if (p.kind === 'rim') {
      p.py += shift; p.px += (p.x - p.px) * 0.5;
      if (p.wheel && !p.wheel.center.pin) {
        const c = p.wheel.center;
        c.y += shift; c.py += shift;
      }
    } else {
      p.py += shift;
    }
    return -shift;
  }
  if (d >= p.r) return 0;
  if (d < 0.001) { ox = 0; oy = -1; d = 1; }
  const push = (p.r - d) / d;
  const pushX = ox * push, pushY = oy * push;
  p.x += pushX;
  p.y += pushY;
  // A motor wheel's rim is repositioned by its spin every step; if the
  // ground push also became velocity, the wheel would ratchet skyward
  // (the push is the only thing lifting it). Move the rim's previous
  // position by the same push so the push carries no velocity. Other
  // bodies keep the push as velocity, which is what makes them bounce.
  // Then ground friction: a rim in contact grips, so the wheel rolls
  // around the contact point instead of sliding.
  // The push also moves the wheel's centre by the same amount: the wheel
  // is one rigid body, and if only the rim rose, the spoke would push the
  // centre down through the ground instead.
  if (p.kind === 'rim') {
    p.px += pushX; p.py += pushY;
    p.px += (p.x - p.px) * 0.5;
    if (p.wheel && !p.wheel.center.pin) {
      const c = p.wheel.center;
      c.x += pushX; c.y += pushY; c.px += pushX; c.py += pushY;
    }
  }
  return p.r - d;
}

// A body against a beam: push the body out of the beam and share the push
// with the beam's ends, weighted by inverse mass, so the beam takes load.
// Returns the overlap, or 0.
function collidePointStick(p, s) {
  const x1 = s.a.x, y1 = s.a.y, x2 = s.b.x, y2 = s.b.y;
  const dx = x2 - x1, dy = y2 - y1;
  const len2 = dx * dx + dy * dy;
  let t = len2 === 0 ? 0 : ((p.x - x1) * dx + (p.y - y1) * dy) / len2;
  t = Math.max(0, Math.min(1, t));
  const cx = x1 + dx * t, cy = y1 + dy * t;
  let ox = p.x - cx, oy = p.y - cy;
  let d = Math.hypot(ox, oy);
  const minD = p.r + 3;
  if (d >= minD) return 0;
  if (d < 0.001) { ox = 0; oy = -1; d = 1; }
  const overlap = minD - d;
  const nx = ox / d, ny = oy / d;
  const wp = p.invMass;
  const wa = s.a.invMass * (1 - t);
  const wb = s.b.invMass * t;
  const sum = wp + wa + wb;
  if (sum === 0) return 0;
  const pushP = overlap * ((wa + wb) / sum);
  const pushA = overlap * (wp / sum) * (1 - t);
  const pushB = overlap * (wp / sum) * t;
  p.x += nx * pushP;
  p.y += ny * pushP;
  // As with terrain: a motor rim must not turn a beam's push into velocity,
  // or a wheel resting on a bridge deck ratchets skyward. The deck also
  // grips the rim, as the ground does, and pushes the whole wheel.
  if (p.kind === 'rim') {
    p.px += nx * pushP; p.py += ny * pushP;
    p.px += (p.x - p.px) * 0.5;
    if (p.wheel && !p.wheel.center.pin) {
      const c = p.wheel.center;
      c.x += nx * pushP; c.y += ny * pushP;
      c.px += nx * pushP; c.py += ny * pushP;
    }
  }
  if (!s.a.pin) { s.a.x -= nx * pushA; s.a.y -= ny * pushA; }
  if (!s.b.pin) { s.b.x -= nx * pushB; s.b.y -= ny * pushB; }
  return overlap;
}

function collidePoints(a, b) {
  const dx = b.x - a.x, dy = b.y - a.y;
  const min = a.r + b.r;
  const d2 = dx * dx + dy * dy;
  if (d2 >= min * min || d2 === 0) return 0;
  const d = Math.sqrt(d2);
  const overlap = min - d;
  const nx = dx / d, ny = dy / d;
  const wa = a.invMass, wb = b.invMass;
  const sum = wa + wb;
  if (sum === 0) return 0;
  a.x -= nx * overlap * (wa / sum);
  a.y -= ny * overlap * (wa / sum);
  b.x += nx * overlap * (wb / sum);
  b.y += ny * overlap * (wb / sum);
  return overlap;
}

// ---- one fixed step --------------------------------------------------------

const ITERATIONS = 6;

export function stepWorld(world, dt) {
  world.time += dt;
  if (world.quake > 0) world.quake -= dt;
  if (world.gust > 0) world.gust -= dt;
  world.shake = Math.max(0, world.shake - dt * 2.2);

  const g = world.gravity;
  const wind = world.wind + (world.gust > 0 ? 420 : 0);
  const quakeX = world.quake > 0 ? Math.sin(world.time * 31) * 620 : 0;

  for (let sub = 0; sub < 2; sub++) {
    const h = dt / 2;
    // Integrate: verlet with gravity, wind and balloon lift. A wheel's
    // rim is kinematic — the wheel spin places it on the circle every
    // step — so it skips the integrate entirely: with the spokes visual
    // (not solved), gravity would otherwise sag the rim off the circle a
    // little each step, the spin would preserve the drifted radius, and
    // the rim would spiral out and fall off the world.
    for (const p of world.points) {
      if (p.pin || p.dead || p.kind === 'rim') continue;
      const vx = (p.x - p.px) * 0.995;
      const vy = (p.y - p.py) * 0.995;
      p.px = p.x; p.py = p.y;
      p.x += vx + (wind * p.invMass * 0.12 + quakeX * p.invMass * 0.3) * h * h;
      p.y += vy + g * h * h;
    }
    for (const b of world.balloons) {
      if (b.dead) continue;
      const p = b.point;
      if (p.pin || p.dead) continue;
      p.y -= b.lift * h * h * 0.9;
      p.x += Math.sin(world.time * 1.7 + b.phase) * 6 * h * h;
      // Terminal velocity: a balloon rises at a steady pace, it never
      // accelerates forever. Cap the rise speed (~100 px/s) so a balloon
      // cart climbs gently and stays in frame instead of running away
      // off the top of the world.
      const maxRise = 100 / 120; // px per substep
      if (p.y - p.py < -maxRise) p.py = p.y + maxRise;
    }
    // Relax sticks. Visual sticks (a wheel's spokes and rim ring) are
    // drawn, not solved: they carry no force, so the rim can never shove
    // the centre around and pitch the truck.
    for (let it = 0; it < ITERATIONS; it++) {
      for (const s of world.sticks) {
        if (s.dead || s.visual) continue;
        const mat = MATERIALS[s.mat];
        const a = s.a, b = s.b;
        let dx = b.x - a.x, dy = b.y - a.y;
        const d = Math.hypot(dx, dy) || 0.0001;
        const diff = (d - s.rest) / d;
        // Rope only pulls, never pushes.
        if (mat.rope && diff < 0) continue;
        const wa = a.invMass, wb = b.invMass;
        const sum = wa + wb;
        if (sum === 0) continue;
        const k = mat.stiffness;
        const off = diff * k;
        a.x += dx * off * (wa / sum);
        a.y += dy * off * (wa / sum);
        b.x -= dx * off * (wb / sum);
        b.y -= dy * off * (wb / sum);
      }
      // Terrain collisions for every point except ghosts (a wheel's rim
      // is drawn, not collided; the centre carries the contact).
      for (const p of world.points) {
        if (p.dead || p.ghost) continue;
        for (const seg of world.terrain) {
          collidePointSegment(p, seg);
        }
      }
      // Bodies rest on beams too: balls, wheels, crates and barrels collide
      // with sticks as segments, so a bridge can actually hold a ball.
      // A point never collides with a stick it belongs to, and the push is
      // shared with the stick's ends, so a truck's weight loads the bridge.
      // Points of one assembly never collide with that assembly's own
      // sticks: a spinning rim would otherwise be shoved by its own axle
      // and chassis every frame and the truck would launch skyward.
      for (const p of world.points) {
        if (p.dead || p.kind === 'joint' || p.ghost) continue;
        for (const s of world.sticks) {
          if (s.dead || s.visual || s.a === p || s.b === p || s.mat === 'rope') continue;
          if (p.asm && p.asm === s.a.asm && p.asm === s.b.asm) continue;
          const mx = (s.a.x + s.b.x) / 2, my = (s.a.y + s.b.y) / 2;
          const reach = s.rest / 2 + p.r + 10;
          if (Math.abs(p.x - mx) > reach || Math.abs(p.y - my) > reach) continue;
          collidePointStick(p, s);
        }
      }
      // Circle-circle collisions (balls, wheels, crates, rims).
      // Points of one assembly never collide with each other: a spinning
      // rim would otherwise be shoved by its own chassis corners.
      const pts = world.points;
      for (let i = 0; i < pts.length; i++) {
        const a = pts[i];
        if (a.dead || a.kind === 'joint' || a.ghost) continue;
        for (let j = i + 1; j < pts.length; j++) {
          const b = pts[j];
          if (b.dead || b.kind === 'joint' || b.ghost) continue;
          if (a.asm && a.asm === b.asm) continue;
          collidePoints(a, b);
        }
      }
    }
  }

  // Strain, breakage, motors, fuses, cleanup. Visual sticks never strain
  // or snap: they are decoration, not structure.
  for (const s of world.sticks) {
    if (s.dead || s.visual) continue;
    const d = Math.hypot(s.b.x - s.a.x, s.b.y - s.a.y);
    const strain = Math.abs(d - s.rest) / s.rest;
    s.strain = strain;
    const mat = MATERIALS[s.mat];
    if (strain > mat.breakAt) {
      s.overFrames++;
      if (s.overFrames >= mat.breakFrames) {
        s.dead = true;
        world.stats.breaks++;
        if (world.onBreak) world.onBreak(s);
      }
    } else {
      s.overFrames = 0;
    }
  }
  for (const w of world.wheels || []) {
    if (w.dead || !w.motorOn) continue;
    spinWheel(world, w, w.motorSpeed);
  }
  // Chassis drives: a point (the truck's centre of mass) carries a drive,
  // and the drive sets the whole assembly's horizontal speed, every step.
  // A force on one point could not move the truck: the constraint drag ate
  // it before it reached the wheels. Setting the speed directly, the truck
  // rolls at a steady pace and the wheels turn with it; the vertical motion
  // is still physics, so the bridge still takes the truck's weight.
  for (const p of world.points) {
    if (p.dead || p.pin || !p.drive) continue;
    for (const q of world.points) {
      if (q.dead || q.pin || q.asm !== p.asm || q.kind === 'rim') continue;
      q.px = q.x - p.drive.speed;
    }
  }
  // A wheel's rim spins visually as its centre travels: the rim turns by
  // the centre's travel over the radius, so the wheel reads as rolling.
  // The turn is driven by the wheel's target rolling speed, not by the
  // centre's current speed: driven from the actual speed, a slow wheel
  // never spins its rim up and the truck never gets going. The rim keeps
  // the velocity of this turn (centre travel plus the spin). The spokes
  // are visual only, so the spin can never push the centre around.
  for (const w of world.wheels || []) {
    if (w.dead) continue;
    const c = w.center;
    const travel = w.rollSpeed ?? (c.x - c.px);
    if (Math.abs(travel) < 0.01 || w.r <= 0) continue;
    const ang = travel / w.r;
    const cos = Math.cos(ang), sin = Math.sin(ang);
    for (const r of w.rim) {
      if (r.dead || r.pin) continue;
      // Normalize the offset to the wheel radius before rotating, so any
      // drift can never accumulate into a spiral.
      const dx = r.x - c.x, dy = r.y - c.y;
      const d = Math.hypot(dx, dy) || 0.0001;
      const nx = dx / d, ny = dy / d;
      const ox = r.x, oy = r.y;
      r.x = c.x + (nx * cos - ny * sin) * w.r;
      r.y = c.y + (nx * sin + ny * cos) * w.r;
      r.px = ox; r.py = oy;
    }
  }
  for (const t of world.tnts) {
    if (t.dead) continue;
    if (t.fuse > 0) {
      t.fuse -= dt;
      if (t.fuse <= 0) detonate(world, t);
    }
  }
  // Things that fell into the drink or off the world are gone.
  for (const p of world.points) {
    if (!p.dead && p.y > WORLD_H + 80) {
      if (world.onSplash && p.y < WORLD_H + 120) world.onSplash(p);
      p.dead = true;
    }
  }
  sweep(world);
}

function spinWheel(world, w, speed) {
  // A motor wheel is driven at its centre, not at its rim. Driving the rim
  // spins the wheel in place and the reaction torque wheelies the truck
  // (the rim's tangential motion barely stretches the spokes, so it cannot
  // drag the centre along). Pushing the centre forward instead, the ground
  // friction on the contact point holds that point still while the centre
  // advances, so the rim rolls around it exactly like a real wheel.
  // Positive speed drives right. (The spokes are visual only, so the rim
  // can never fight the centre either way.)
  const target = speed * w.r * 0.016; // px per step
  const c = w.center;
  if (c.dead || c.pin) return;
  const vx = c.x - c.px;
  if (vx < target) {
    const add = Math.min(0.2, target - vx);
    c.px -= add;
  }
}

export function detonate(world, t) {
  t.dead = true;
  t.p.dead = true;
  world.shake = Math.min(1, world.shake + 0.9);
  const R = 190;
  for (const p of world.points) {
    if (p.dead || p.pin) continue;
    const dx = p.x - t.p.x, dy = p.y - t.p.y;
    const d = Math.hypot(dx, dy);
    if (d < R && d > 1) {
      const force = (1 - d / R) * 26;
      p.px -= (dx / d) * force;
      p.py -= (dy / d) * force;
    }
  }
  // Chain reaction: nearby barrels light up.
  for (const other of world.tnts) {
    if (!other.dead && other !== t && other.fuse <= 0) {
      if (Math.hypot(other.p.x - t.p.x, other.p.y - t.p.y) < R) other.fuse = 0.12;
    }
  }
  if (world.onExplode) world.onExplode(t.p.x, t.p.y);
  sweep(world);
}

export function countParts(world) {
  let joints = 0, sticks = 0;
  for (const p of world.points) if (p.user) joints++;
  for (const s of world.sticks) if (!s.dead && !s.visual) sticks++;
  return { points: joints, sticks, balloons: world.balloons.length, tnts: world.tnts.length };
}
