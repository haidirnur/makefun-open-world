// LENTERA — Archipelago of the Dusk Lanterns (make.fun open-world bounty entry).
//
// The game itself is the game/ folder beside this file: plain static files a
// desktop browser plays offline (game/index.html plus its ES modules, no
// library, no network request). This program hands the entry in: it copies
// game/ and screenshots/ to /output and writes /output/dossier.json, the
// summary the judge reads, using the vendored make.fun library unchanged.
//
// Play it locally:  node serve.ts        then open http://localhost:8080
// Test the dossier: mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { cpSync, existsSync, mkdirSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError, type DossierCaps } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// The scorer's caps for this competition: at most 4 screenshots of 256 KiB,
// game/ within the shared /output entry and byte budgets.
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

function copyTree(name: string): number {
  const from = join(here, name);
  if (!existsSync(from)) throw new Error(`${name}/ is missing beside main.ts`);
  cpSync(from, join(out, name), { recursive: true });
  let files = 0;
  const walk = (dir: string): void => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      if (entry.isDirectory()) walk(join(dir, entry.name));
      else if (entry.isFile()) files++;
    }
  };
  walk(from);
  return files;
}

function checkScreenshots(): void {
  const dir = join(here, 'screenshots');
  const names = readdirSync(dir).filter((n) => !n.startsWith('.')).sort();
  if (names.length < 3 || names.length > 4) {
    throw new Error(`screenshots/ holds ${names.length} images; the entry needs 3 or 4`);
  }
  for (const name of names) {
    const bytes = statSync(join(dir, name)).size;
    if (bytes > 262144) throw new Error(`screenshots/${name} is ${bytes} bytes; the cap is 262144`);
    console.log(`  screenshot ${name}: ${bytes} bytes`);
  }
}

function main(): void {
  checkScreenshots();
  mkdirSync(out, { recursive: true });
  const gameFiles = copyTree('game');
  const shots = copyTree('screenshots');
  let dossier: Uint8Array;
  try {
    dossier = buildDossier(out, caps);
  } catch (err) {
    if (err instanceof DossierError) {
      console.error(`main.ts: dossier refused — ${err.message}`);
      console.error('Check screenshots/ (3-4 images, each at most 262144 bytes) and game/ size, then run again.');
      process.exitCode = 1;
      return;
    }
    throw err;
  }
  writeFileSync(join(out, 'dossier.json'), dossier);
  const shotBytes = readdirSync(join(here, 'screenshots'))
    .filter((n) => !n.startsWith('.'))
    .reduce((sum, n) => sum + statSync(join(here, 'screenshots', n)).size, 0);
  console.log(
    `LENTERA handed in: ${gameFiles} game files, ${shots} screenshots (${shotBytes} bytes), ` +
    `dossier.json ${dossier.byteLength} bytes -> ${out}`,
  );
}

main();
