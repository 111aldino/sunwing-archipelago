// Sunwing Archipelago — entry program (Node 22, erasable TypeScript, no build step).
// Copies game/ and screenshots/ to the output directory and writes dossier.json
// with the kit's buildDossier. Deterministic: sorted file walk, no timestamps,
// no randomness — two runs over the same repository produce byte-identical output.
import { cpSync, mkdirSync, rmSync, writeFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';

const repoRoot = dirname(fileURLToPath(import.meta.url));
const outputDir = process.env.MAKEFUN_OUTPUT_DIR || '/output';

function copyTree(name: string): void {
  const from = join(repoRoot, name);
  const to = join(outputDir, name);
  if (!existsSync(from)) throw new Error(`missing ${name}/ in repository`);
  rmSync(to, { recursive: true, force: true });
  cpSync(from, to, { recursive: true, dereference: false });
}

mkdirSync(outputDir, { recursive: true });
copyTree('game');
copyTree('screenshots');
// Fail loudly rather than hand in an entry without its cover or entry page.
for (const required of ['game/index.html', 'screenshots/1-cover.jpg']) {
  if (!existsSync(join(outputDir, required))) {
    throw new Error(`output is missing ${required}`);
  }
}

const dossier = buildDossier(outputDir, {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
});
writeFileSync(join(outputDir, 'dossier.json'), dossier);
console.log(`Sunwing Archipelago: game/ + screenshots/ + dossier.json (${dossier.length} bytes) -> ${outputDir}`);
