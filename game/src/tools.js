// TUMBLEYARD tools: what the mouse does for each toolbar choice.
//
// Beam and rope are drag gestures: press to start, drag to preview, release
// to build. Everything else is a click. Grab holds a point with a spring so
// the player can drag a whole structure around. Every build action pushes an
// undo snapshot (points and sticks as plain data) so Ctrl+Z can take it back.

import { addPoint, addStick, removeNear } from './engine.js';
import { buildBeam, buildRope, buildWheel, buildBall, buildCrate, buildBalloon, buildTNT, MATERIALS } from './materials.js';

export const TOOLS = [
  { id: 'beam', key: '1', name: 'Wood beam', hint: 'Drag to draw a wooden beam. It bends and snaps under strain.' },
  { id: 'steel', key: '2', name: 'Steel beam', hint: 'Drag to draw a steel beam. Strong and heavy.' },
  { id: 'rope', key: '3', name: 'Rope', hint: 'Drag to string a rope. It only pulls, never pushes.' },
  { id: 'wheel', key: '4', name: 'Wheel', hint: 'Click to place a motor wheel. It spins when motors are on.' },
  { id: 'balloon', key: '5', name: 'Balloon', hint: 'Click near a joint to tie a balloon to it. Click empty sky for a free floater.' },
  { id: 'ball', key: '6', name: 'Ball', hint: 'Click to drop a ball. Size: S / M / L in the toolbar.' },
  { id: 'crate', key: '7', name: 'Crate', hint: 'Click to drop a wooden crate.' },
  { id: 'pin', key: '8', name: 'Pin', hint: 'Click a joint to pin it to the sky, or unpin it.' },
  { id: 'grab', key: '9', name: 'Grab', hint: 'Drag any part around. Fling it and let go.' },
  { id: 'tnt', key: '0', name: 'TNT', hint: 'Click to place a barrel. Click a barrel to light its fuse.' },
  { id: 'eraser', key: 'x', name: 'Eraser', hint: 'Click or drag to delete parts.' },
];

const SNAP = 20;

export function nearestPoint(world, x, y, maxDist = 16) {
  let best = null, bestD = maxDist;
  for (const p of world.points) {
    if (p.dead) continue;
    const d = Math.hypot(p.x - x, p.y - y);
    if (d < bestD) { bestD = d; best = p; }
  }
  return best;
}

export function snapToGrid(x, y) {
  return { x: Math.round(x / SNAP) * SNAP, y: Math.round(y / SNAP) * SNAP };
}

export function createToolState(world, hooks) {
  return {
    world,
    hooks, // { pushUndo(), onBuild(), onErase() }
    tool: 'beam',
    ballSize: 1,
    dragStart: null, // {x, y} for beam/rope preview
    dragPoint: null, // grabbed point for the grab tool
    erasing: false,
    mouse: { x: 0, y: 0, down: false },
  };
}

export function setTool(state, id) {
  state.tool = id;
  state.dragStart = null;
  state.dragPoint = null;
}

function buildAt(state, tool, x, y, sx, sy) {
  const world = state.world;
  const snapped = snapToGrid(x, y);
  const near = nearestPoint(world, x, y, 18);
  const px = near ? near.x : snapped.x;
  const py = near ? near.y : snapped.y;
  if (tool === 'beam' || tool === 'steel') {
    const start = snapToGrid(sx, sy);
    const nearStart = nearestPoint(world, sx, sy, 18);
    const x1 = nearStart ? nearStart.x : start.x;
    const y1 = nearStart ? nearStart.y : start.y;
    // Tool ids are 'beam'/'steel'; the materials are 'wood'/'steel'.
    const matName = tool === 'steel' ? 'steel' : 'wood';
    const pts = buildBeam(world, x1, y1, px, py, matName);
    // Weld the ends onto nearby joints so new beams join old work.
    weldEnds(world, pts, x1, y1, px, py);
    return pts.length > 0;
  }
  if (tool === 'rope') {
    const pts = buildRope(world, sx, sy, px, py);
    return pts.length > 0;
  }
  return false;
}

function weldEnds(world, pts, x1, y1, x2, y2) {
  if (!pts || pts.length === 0) return;
  for (const [end, x, y] of [[pts[0], x1, y1], [pts[pts.length - 1], x2, y2]]) {
    const near = nearestPoint(world, x, y, 18);
    if (near && near !== end) {
      addStick(world, end, near, 'wood');
    }
  }
}

export function pointerDown(state, x, y) {
  const world = state.world;
  const tool = state.tool;
  state.mouse.down = true;
  state.mouse.x = x; state.mouse.y = y;
  if (tool === 'beam' || tool === 'steel' || tool === 'rope') {
    state.dragStart = { x, y };
    return;
  }
  if (tool === 'grab') {
    const p = nearestPoint(world, x, y, 26);
    if (p && !p.pin) state.dragPoint = p;
    return;
  }
  if (tool === 'eraser') {
    state.erasing = true;
    state.hooks.pushUndo();
    removeNear(world, x, y, 26);
    state.hooks.onErase();
    return;
  }
  state.hooks.pushUndo();
  if (tool === 'wheel') {
    buildWheel(world, x, y, 26, true);
  } else if (tool === 'balloon') {
    const near = nearestPoint(world, x, y, 60);
    if (near) {
      buildBalloon(world, near);
    } else {
      const p = addPoint(world, x, y, { r: 4, invMass: 0.5, kind: 'joint' });
      buildBalloon(world, p);
    }
  } else if (tool === 'ball') {
    buildBall(world, x, y, state.ballSize);
  } else if (tool === 'crate') {
    buildCrate(world, x, y, 34);
  } else if (tool === 'pin') {
    const p = nearestPoint(world, x, y, 20);
    if (p) {
      p.pin = !p.pin;
      p.px = p.x; p.py = p.y;
    }
  } else if (tool === 'tnt') {
    const hit = world.tnts.find((t) => !t.dead && Math.hypot(t.p.x - x, t.p.y - y) < 24);
    if (hit) hit.fuse = 1;
    else buildTNT(world, x, y);
  }
  state.hooks.onBuild();
}

export function pointerMove(state, x, y) {
  const world = state.world;
  state.mouse.x = x; state.mouse.y = y;
  if (state.erasing) {
    removeNear(world, x, y, 26);
    return;
  }
  if (state.dragPoint) {
    const p = state.dragPoint;
    if (p.dead) { state.dragPoint = null; return; }
    // A soft spring: the point chases the cursor instead of teleporting.
    p.px += (x - p.x) * 0.35;
    p.py += (y - p.y) * 0.35;
  }
}

export function pointerUp(state, x, y) {
  const world = state.world;
  state.mouse.down = false;
  if (state.erasing) { state.erasing = false; return; }
  if (state.dragPoint) { state.dragPoint = null; return; }
  if (state.dragStart) {
    const s = state.dragStart;
    state.dragStart = null;
    if (Math.hypot(x - s.x, y - s.y) < 10) return;
    state.hooks.pushUndo();
    if (buildAt(state, state.tool, x, y, s.x, s.y)) state.hooks.onBuild();
  }
}

// ---- undo -----------------------------------------------------------------

export function snapshotWorld(world) {
  return JSON.stringify({
    points: world.points.map((p) => ({
      x: p.x, y: p.y, px: p.px, py: p.py, pin: p.pin, r: p.r,
      invMass: p.invMass, kind: p.kind, user: p.user, color: p.color || null,
      preset: !!p.preset, truck: !!p.truck, asm: p.asm || null,
      drive: p.drive ? { ...p.drive } : null, ghost: !!p.ghost,
    })),
    wheels: (world.wheels || []).map((w) => ({
      center: world.points.indexOf(w.center),
      motorOn: w.motorOn, motorSpeed: w.motorSpeed, rollSpeed: w.rollSpeed ?? null,
    })),
    sticks: world.sticks.map((s) => ({
      a: world.points.indexOf(s.a), b: world.points.indexOf(s.b), mat: s.mat,
      visual: !!s.visual,
    })),
    balloons: world.balloons.map((b) => ({ point: world.points.indexOf(b.point), hue: b.hue })),
    tnts: world.tnts.map((t) => ({ point: world.points.indexOf(t.p) })),
  });
}

export function restoreWorld(world, json) {
  const data = JSON.parse(json);
  world.points = [];
  world.sticks = [];
  world.balloons = [];
  world.tnts = [];
  world.wheels = [];
  const pts = data.points.map((d) => {
    const p = addPoint(world, d.x, d.y, { r: d.r, invMass: d.invMass, kind: d.kind, user: d.user, pin: d.pin });
    p.px = d.px; p.py = d.py;
    p.color = d.color;
    p.preset = d.preset;
    p.truck = d.truck;
    p.asm = d.asm;
    p.drive = d.drive;
    p.ghost = d.ghost;
    return p;
  });
  for (const s of data.sticks) {
    if (pts[s.a] && pts[s.b]) {
      const st = addStick(world, pts[s.a], pts[s.b], s.mat);
      if (st && s.visual) st.visual = true;
    }
  }
  for (const b of data.balloons) {
    if (pts[b.point]) {
      const bl = buildBalloon(world, pts[b.point]);
      bl.hue = b.hue;
    }
  }
  for (const t of data.tnts) {
    if (pts[t.point]) {
      const tn = buildTNT(world, pts[t.point].x, pts[t.point].y);
      tn.p.dead = true;
      tn.p = pts[t.point];
    }
  }
  // Wheels are rebuilt from their sticks; re-register them for motors,
  // keeping each wheel's own motor setting from the snapshot.
  const wheelCenters = new Set();
  for (const p of world.points) if (p.kind === 'wheel') wheelCenters.add(p);
  const savedWheels = new Map((data.wheels || []).map((w) => [pts[w.center], w]));
  for (const c of wheelCenters) {
    const rim = world.sticks.filter((s) => s.a === c && s.b.kind === 'rim').map((s) => s.b);
    if (rim.length >= 4) {
      const r = rim.length ? Math.hypot(rim[0].x - c.x, rim[0].y - c.y) : 26;
      const saved = savedWheels.get(c);
      const wheel = {
        center: c, rim, r,
        motorOn: saved ? saved.motorOn : true,
        motorSpeed: saved ? saved.motorSpeed : 10,
        rollSpeed: saved ? saved.rollSpeed : undefined,
        dead: false,
      };
      for (const p of rim) p.wheel = wheel;
      world.wheels.push(wheel);
    }
  }
}
