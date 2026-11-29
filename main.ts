// TUMBLEYARD hand-in (Node 22, standard library only): the game is this
// directory's game/ folder — plain static files a desktop browser loads
// offline — and this program hands it in. It copies game/ and screenshots/
// from beside this file to /output and writes /output/dossier.json, the
// summary the judge reads, with the vendored make.fun library.
//
// Serve it locally with `node serve.ts`, then open http://localhost:8080.
// Outside the grader's container, MAKEFUN_OUTPUT_DIR stands in for /output:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { cpSync, existsSync, mkdirSync, writeFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// The scorer's caps, as the kit's RULES.txt states them: the dossier text is
// capped at 160 KiB, at most 4 screenshots of 256 KiB each, game/ holds at
// most 993 entries and 48 MiB, and no path under game/ is over 1000 bytes.
const CAPS = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

function fail(message) {
  console.error(`main.ts: ${message}`);
  process.exitCode = 1;
}

// A quick local pre-flight, so a missing file is caught here with a plain
// message instead of inside buildDossier's first refusal.
function preflight() {
  const problems = [];
  const gameDir = join(here, 'game');
  if (!existsSync(join(gameDir, 'index.html'))) {
    problems.push('game/index.html is missing');
  }
  const shotsDir = join(here, 'screenshots');
  if (!existsSync(shotsDir)) {
    problems.push('screenshots/ is missing');
  } else {
    const shots = readdirSync(shotsDir).filter((n) => !n.startsWith('.')).sort();
    if (shots.length < 3 || shots.length > 4) {
      problems.push(`screenshots/ holds ${shots.length} images (need 3 or 4)`);
    }
    for (const name of shots) {
      const size = statSync(join(shotsDir, name)).size;
      if (size > CAPS.screenshots.max_bytes) {
        problems.push(`screenshots/${name} is ${size} bytes (max ${CAPS.screenshots.max_bytes})`);
      }
    }
  }
  return problems;
}

const problems = preflight();
if (problems.length > 0) {
  for (const p of problems) fail(p);
  process.exit(1);
}

mkdirSync(out, { recursive: true });
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
if (existsSync(join(here, 'screenshots'))) {
  cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });
}

try {
  const dossier = buildDossier(out, CAPS);
  writeFileSync(join(out, 'dossier.json'), dossier);
  console.log(`main.ts: wrote ${join(out, 'dossier.json')} (${dossier.length} bytes)`);
} catch (err) {
  if (err instanceof DossierError) {
    // buildDossier stops at its first refusal; its message names the file
    // and the cap. The grader keeps a run's output from you, so a local run
    // (above) is where you read this before you submit.
    fail(`no dossier.json written: ${err.message}`);
  } else {
    throw err;
  }
}
