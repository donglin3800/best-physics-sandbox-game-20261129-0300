// TUMBLEYARD materials: what things are made of, and the builders that
// turn a mouse gesture into physical parts.
//
// Wood bends and snaps, steel holds far more but weighs more, rope only
// pulls. Every builder returns the points it made so the tools can snap new
// work onto old work.

import { addPoint, addStick } from './engine.js';

export const MATERIALS = {
  wood: {
    label: 'Wood beam',
    color: '#b07a3e',
    dark: '#8a5c28',
    light: '#d9a45f',
    breakAt: 0.16, // strain at which the stick starts to fail
    breakFrames: 6, // frames over the limit before it snaps
    stiffness: 0.9,
    rope: false,
    weight: 1,
  },
  steel: {
    label: 'Steel beam',
    color: '#8d99a8',
    dark: '#5d6875',
    light: '#c3cedb',
    breakAt: 0.30,
    breakFrames: 10,
    stiffness: 1,
    rope: false,
    weight: 1.8,
  },
  rope: {
    label: 'Rope',
    color: '#a98a56',
    dark: '#7d6539',
    light: '#cbb37e',
    breakAt: 0.55,
    breakFrames: 8,
    stiffness: 0.9,
    rope: true,
    weight: 0.8,
  },
};

export const BALL_SIZES = [
  { name: 'Small', r: 12, invMass: 1.4 },
  { name: 'Medium', r: 20, invMass: 1 },
  { name: 'Heavy', r: 30, invMass: 0.55 },
];

// A beam between two points, split into short segments so it can bend and
// snap in the middle instead of behaving like one rigid bar.
export function buildBeam(world, x1, y1, x2, y2, matName) {
  const len = Math.hypot(x2 - x1, y2 - y1);
  if (len < 8) return [];
  const mat = MATERIALS[matName] || MATERIALS.wood;
  const step = 46;
  const n = Math.max(1, Math.round(len / step));
  const pts = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const p = addPoint(world, x1 + (x2 - x1) * t, y1 + (y2 - y1) * t, {
      r: 3,
      invMass: 1 / mat.weight,
      kind: 'joint',
    });
    pts.push(p);
  }
  for (let i = 0; i < n; i++) addStick(world, pts[i], pts[i + 1], matName);
  return pts;
}

// A rope: many short links that only pull, so it sags and swings.
export function buildRope(world, x1, y1, x2, y2) {
  const len = Math.hypot(x2 - x1, y2 - y1);
  if (len < 10) return [];
  const n = Math.max(1, Math.round(len / 18));
  const pts = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const p = addPoint(world, x1 + (x2 - x1) * t, y1 + (y2 - y1) * t, {
      r: 2,
      invMass: 1 / MATERIALS.rope.weight,
      kind: 'joint',
    });
    pts.push(p);
  }
  for (let i = 0; i < n; i++) addStick(world, pts[i], pts[i + 1], 'rope');
  return pts;
}

// A wheel: a centre point, eight rim points and spokes. The centre carries
// the wheel's whole contact radius (orbit + rim size), so the wheel rests
// on the ground as one point; the rim points are ghosts, drawn but never
// colliding. Rim points used to collide with the ground and the axle, and
// the motor's push through the spokes launched the truck, sank its wheels
// and folded the chassis. The rim only spins visually now (see stepWorld).
export function buildWheel(world, x, y, r = 26, motor = true) {
  const center = addPoint(world, x, y, { r: r + 7, invMass: 0.9, kind: 'wheel' });
  const rim = [];
  const N = 8;
  for (let i = 0; i < N; i++) {
    const a = (i / N) * Math.PI * 2;
    const p = addPoint(world, x + Math.cos(a) * r, y + Math.sin(a) * r, {
      r: 7,
      // Light: the rim is a visual ring, and heavy rim points would anchor
      // the centre through the spokes and stop the wheel rolling.
      invMass: 2,
      kind: 'rim',
    });
    p.ghost = true;
    rim.push(p);
    // Spokes are visual only: they draw the wheel, but a physical spoke
    // would let the rim's spin (or stillness) shove the centre around and
    // pitch the truck. The centre carries the wheel alone.
    const spoke = addStick(world, center, p, 'steel');
    if (spoke) spoke.visual = true;
  }
  // Rim ring: connect each rim point to its neighbours.
  for (let i = 0; i < N; i++) {
    const ring = addStick(world, rim[i], rim[(i + 1) % N], 'steel');
    if (ring) ring.visual = true;
  }
  const wheel = { center, rim, r, motorOn: motor, motorSpeed: 10, dead: false };
  // A motor wheel's target rolling speed, for the rim spin in stepWorld.
  if (motor) wheel.rollSpeed = 10 * r * 0.016;
  // Rim points know their wheel, so the ground can push the whole wheel
  // (centre included) instead of only the one point in contact.
  for (const p of rim) p.wheel = wheel;
  world.wheels = world.wheels || [];
  world.wheels.push(wheel);
  return wheel;
}

export function buildBall(world, x, y, sizeIdx = 1) {
  const size = BALL_SIZES[sizeIdx] || BALL_SIZES[1];
  const colors = ['#e4572e', '#2e86e4', '#f2b705', '#7ec850', '#9b5de5'];
  const p = addPoint(world, x, y, {
    r: size.r,
    invMass: size.invMass,
    kind: 'ball',
  });
  p.color = colors[Math.floor(Math.random() * colors.length)];
  return p;
}

// A crate: four corners, edge sticks and a cross brace.
export function buildCrate(world, x, y, s = 34) {
  const h = s / 2;
  const corners = [
    addPoint(world, x - h, y - h, { r: 4, invMass: 0.8, kind: 'crate' }),
    addPoint(world, x + h, y - h, { r: 4, invMass: 0.8, kind: 'crate' }),
    addPoint(world, x + h, y + h, { r: 4, invMass: 0.8, kind: 'crate' }),
    addPoint(world, x - h, y + h, { r: 4, invMass: 0.8, kind: 'crate' }),
  ];
  for (let i = 0; i < 4; i++) addStick(world, corners[i], corners[(i + 1) % 4], 'wood');
  addStick(world, corners[0], corners[2], 'wood');
  addStick(world, corners[1], corners[3], 'wood');
  return corners;
}

// A balloon tied to a point: it pulls that point skyward.
export function buildBalloon(world, point) {
  const b = {
    point,
    // Lift is a per-point pull, but gravity drags every point of the
    // thing it carries: two balloons must lift a six-point cart, so the
    // pull has to clear three points' gravity each. The rise-speed cap
    // in the engine keeps a lone balloon from becoming a rocket.
    lift: 3300,
    phase: Math.random() * Math.PI * 2,
    hue: ['#e4572e', '#f2b705', '#2e86e4', '#e56b9b'][Math.floor(Math.random() * 4)],
    dead: false,
  };
  world.balloons.push(b);
  return b;
}

export function buildTNT(world, x, y) {
  const p = addPoint(world, x, y, { r: 15, invMass: 0.7, kind: 'tnt' });
  const t = { p, fuse: 0, dead: false };
  world.tnts.push(t);
  return t;
}

// The test truck: a chassis on two motor wheels that drives right.
export function buildTruck(world, x, y) {
  // One assembly id for every point of this truck, so its own parts never
  // collide with each other (see engine.js).
  const asm = `truck-${world._asmCount = (world._asmCount || 0) + 1}`;
  // The truck's wheels are passive rollers; the chassis itself is driven
  // (see the drive on the centre of mass below). Motor wheels fought each
  // other through the axles and folded the truck.
  const wheels = [buildWheel(world, x + 16, y + 22, 20, false), buildWheel(world, x + 74, y + 22, 20, false)];
  // The truck's wheels roll at the chassis drive's speed.
  for (const w of wheels) w.rollSpeed = 2.2;
  for (const w of wheels) {
    w.center.asm = asm;
    for (const r of w.rim) r.asm = asm;
  }
  const h = 14;
  const corners = [
    addPoint(world, x, y - h, { r: 4, invMass: 0.7, kind: 'crate' }),
    addPoint(world, x + 90, y - h, { r: 4, invMass: 0.7, kind: 'crate' }),
    addPoint(world, x + 90, y + h, { r: 4, invMass: 0.7, kind: 'crate' }),
    addPoint(world, x, y + h, { r: 4, invMass: 0.7, kind: 'crate' }),
  ];
  for (const c of corners) c.asm = asm;
  // The chassis centre of mass, as a joint. The axles run from here to the
  // wheel centres, not from the corners: a drive force reaching the chassis
  // at its own height cannot pitch it nose-up, while corner axles levered
  // the truck into a wheelie.
  const com = addPoint(world, x + 45, y, { r: 3, invMass: 0.5, kind: 'joint' });
  com.asm = asm;
  // The truck's engine: the whole chassis rolls right at a steady 2.2 px
  // per step (about 130 px/s). The wheels turn with it; see stepWorld.
  com.drive = { speed: 1.1 }; // 1.1 per substep, ~2.2 px per step: the
  // integrate runs twice per step, so 1.1 here matches the wheels'
  // rollSpeed of 2.2 and the rim rolls without slipping.
  for (const c of corners) addStick(world, com, c, 'steel');
  for (const w of wheels) addStick(world, com, w.center, 'steel');
  // Corner axles too: the centre axles alone let the wheels swing together
  // under the chassis like a trailer. Tied to their own corners, each wheel
  // stays at its end of the truck.
  addStick(world, corners[0], wheels[0].center, 'steel');
  addStick(world, corners[3], wheels[0].center, 'steel');
  addStick(world, corners[1], wheels[1].center, 'steel');
  addStick(world, corners[2], wheels[1].center, 'steel');
  for (let i = 0; i < 4; i++) addStick(world, corners[i], corners[(i + 1) % 4], 'steel');
  addStick(world, corners[0], corners[2], 'steel');
  // A little cab on top so it reads as a truck.
  const cab = [
    addPoint(world, x + 58, y - h - 16, { r: 3, invMass: 0.8, kind: 'joint' }),
    addPoint(world, x + 88, y - h - 16, { r: 3, invMass: 0.8, kind: 'joint' }),
  ];
  for (const p of cab) p.asm = asm;
  addStick(world, corners[1], cab[1], 'steel');
  addStick(world, cab[0], cab[1], 'steel');
  addStick(world, cab[0], corners[1], 'steel');
  return { corners, wheels, cab };
}
