// TUMBLEYARD interface: the toolbar, the goals panel, the environment
// sliders and the test buttons. Plain DOM around the canvas, wired to the
// game state the main loop owns.

import { TOOLS, setTool } from './tools.js';
import { GOALS } from './presets.js';

const TOOL_ICONS = {
  beam: '<svg viewBox="0 0 24 24"><rect x="2" y="10" width="20" height="4" rx="2"/></svg>',
  steel: '<svg viewBox="0 0 24 24"><rect x="2" y="10" width="20" height="4" rx="2"/><circle cx="6" cy="12" r="1.2"/><circle cx="18" cy="12" r="1.2"/></svg>',
  rope: '<svg viewBox="0 0 24 24"><path d="M3 5 Q 12 20 21 5" fill="none" stroke-width="2.4"/></svg>',
  wheel: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9" fill="none" stroke-width="2.4"/><circle cx="12" cy="12" r="2.4"/><path d="M12 3v18M3 12h18" stroke-width="1.6"/></svg>',
  balloon: '<svg viewBox="0 0 24 24"><ellipse cx="12" cy="8" rx="7" ry="8"/><path d="M12 16 L12 22" stroke-width="2"/></svg>',
  ball: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/></svg>',
  crate: '<svg viewBox="0 0 24 24"><rect x="4" y="4" width="16" height="16" rx="1"/><path d="M4 4l16 16M20 4L4 20" stroke-width="1.6"/></svg>',
  pin: '<svg viewBox="0 0 24 24"><path d="M12 2 L12 14 M12 14 L7 22 M12 14 L17 22"/><circle cx="12" cy="8" r="4"/></svg>',
  grab: '<svg viewBox="0 0 24 24"><path d="M8 12 V6 a2 2 0 0 1 4 0 v5 V5 a2 2 0 0 1 4 0 v6 V7 a2 2 0 0 1 4 0 v8 a7 7 0 0 1-7 7 h-1 a7 7 0 0 1-6-3 l-2-3 a2 2 0 0 1 3-2 l1 1z" fill="none" stroke-width="1.8"/></svg>',
  tnt: '<svg viewBox="0 0 24 24"><circle cx="12" cy="13" r="8"/><path d="M12 5 L16 2" stroke-width="2"/></svg>',
  eraser: '<svg viewBox="0 0 24 24"><path d="M5 15 L14 6 l5 5 -7 7 H8 l-3-3z M8 18 h13" fill="none" stroke-width="1.8"/></svg>',
};

export function buildToolbar(game) {
  const bar = document.getElementById('toolbar');
  bar.innerHTML = '';
  for (const tool of TOOLS) {
    const btn = document.createElement('button');
    btn.className = 'tool';
    btn.dataset.tool = tool.id;
    btn.title = `${tool.name} (${tool.key}) — ${tool.hint}`;
    btn.innerHTML = `<span class="icon">${TOOL_ICONS[tool.id] || ''}</span><span class="label">${tool.name}</span><span class="key">${tool.key.toUpperCase()}</span>`;
    btn.addEventListener('click', () => {
      setTool(game.toolState, tool.id);
      refreshToolbar(game);
      game.audio && game.sfx.click(game.audio);
    });
    bar.appendChild(btn);
  }
  refreshToolbar(game);
}

export function refreshToolbar(game) {
  const bar = document.getElementById('toolbar');
  if (!bar) return;
  for (const btn of bar.querySelectorAll('.tool')) {
    btn.classList.toggle('active', btn.dataset.tool === game.toolState.tool);
  }
  const hint = document.getElementById('tool-hint');
  const tool = TOOLS.find((t) => t.id === game.toolState.tool);
  if (hint && tool) hint.textContent = tool.hint;
}

export function buildGoalsPanel(game) {
  const list = document.getElementById('goal-list');
  list.innerHTML = '';
  for (const g of game.goals) {
    const li = document.createElement('li');
    li.id = `goal-${g.id}`;
    li.innerHTML = `<span class="tick">○</span><div><b>${g.name}</b><small>${g.hint}</small></div>`;
    list.appendChild(li);
  }
  refreshGoals(game);
}

export function refreshGoals(game) {
  const done = game.goals.filter((g) => g.done).length;
  const counter = document.getElementById('goal-count');
  if (counter) counter.textContent = `${done} / ${game.goals.length} goals`;
  for (const g of game.goals) {
    const li = document.getElementById(`goal-${g.id}`);
    if (!li) continue;
    li.classList.toggle('done', g.done);
    li.querySelector('.tick').textContent = g.done ? '✓' : '○';
  }
}

export function showBanner(game, text, sub) {
  const banner = document.getElementById('banner');
  banner.querySelector('h2').textContent = text;
  banner.querySelector('p').textContent = sub || '';
  banner.classList.add('show');
  clearTimeout(showBanner._t);
  showBanner._t = setTimeout(() => banner.classList.remove('show'), 3600);
}

export function updateStats(game) {
  const el = document.getElementById('stats');
  if (!el) return;
  const c = game.countParts();
  el.textContent = `Parts ${c.points} joints · ${c.sticks} beams · ${c.balloons} balloons · ${c.tnts} TNT · ${game.fps} fps`;
}

export function setPaused(game, paused) {
  game.paused = paused;
  const btn = document.getElementById('btn-pause');
  if (btn) btn.textContent = paused ? '▶ Play' : '⏸ Pause';
}

export function bindControls(game) {
  const on = (id, fn) => {
    const el = document.getElementById(id);
    if (el) el.addEventListener('click', fn);
  };
  on('btn-pause', () => setPaused(game, !game.paused));
  on('btn-undo', () => game.doUndo());
  on('btn-clear', () => game.doClear());
  on('btn-sound', (e) => {
    game.audio.muted = !game.audio.muted;
    e.currentTarget.textContent = game.audio.muted ? '🔇 Sound off' : '🔊 Sound on';
  });
  on('btn-motors', (e) => {
    game.motorsOn = !game.motorsOn;
    for (const w of game.world.wheels || []) w.motorOn = game.motorsOn;
    e.currentTarget.classList.toggle('off', !game.motorsOn);
    e.currentTarget.textContent = game.motorsOn ? '⚙ Motors on' : '⚙ Motors off';
  });
  on('btn-truck', () => game.spawnTruck());
  on('btn-wreck', () => game.spawnWreckingBall());
  on('btn-quake', () => game.fireQuake());
  on('btn-gust', () => game.fireGust());
  on('btn-detonate', () => game.detonateAll());
  on('btn-demo-bridge', () => game.loadDemo('bridge'));
  on('btn-demo-rig', () => game.loadDemo('rig'));
  on('btn-demo-tower', () => game.loadDemo('tower'));
  on('btn-demo-bridge2', () => game.loadDemo('bridge'));
  on('btn-demo-rig2', () => game.loadDemo('rig'));
  on('btn-demo-tower2', () => game.loadDemo('tower'));
  on('btn-demo-empty', () => game.loadDemo('empty'));
  on('btn-start', () => {
    document.getElementById('overlay').classList.add('hidden');
    game.ensureAudio();
    game.loadDemo('bridge');
  });
  on('btn-how', () => {
    document.getElementById('overlay').classList.remove('hidden');
  });
  const speed = document.getElementById('speed');
  if (speed) speed.addEventListener('change', () => { game.speed = parseFloat(speed.value); });
  const gravity = document.getElementById('gravity');
  if (gravity) gravity.addEventListener('input', () => {
    game.world.gravity = parseInt(gravity.value, 10);
    document.getElementById('gravity-val').textContent = `${gravity.value}`;
  });
  const wind = document.getElementById('wind');
  if (wind) wind.addEventListener('input', () => {
    game.world.wind = parseInt(wind.value, 10);
    document.getElementById('wind-val').textContent = `${wind.value > 0 ? '+' : ''}${wind.value}`;
  });
  const sizes = document.querySelectorAll('#ball-sizes button');
  sizes.forEach((b) => b.addEventListener('click', () => {
    game.toolState.ballSize = parseInt(b.dataset.size, 10);
    sizes.forEach((x) => x.classList.toggle('active', x === b));
  }));
  window.addEventListener('keydown', (e) => {
    if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT')) return;
    const tool = TOOLS.find((t) => t.key === e.key.toLowerCase());
    if (tool) {
      setTool(game.toolState, tool.id);
      refreshToolbar(game);
      return;
    }
    if (e.key === ' ') { e.preventDefault(); setPaused(game, !game.paused); }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); game.doUndo(); }
    if (e.key.toLowerCase() === 'r' && !e.ctrlKey && !e.metaKey) game.doClear();
  });
}

export { GOALS };
