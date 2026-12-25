/* Roda todo arquivo tests/*.mjs (menos este e lib/), um de cada vez, e resume
   quantos passaram/falharam. Uso: node tests/run-all.mjs */

import { spawnSync } from 'node:child_process';
import { readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const arquivos = readdirSync(HERE)
  .filter((f) => f.endsWith('.mjs') && f !== 'run-all.mjs')
  .sort();

let ok = 0;
const falharam = [];
for (const arquivo of arquivos) {
  process.stdout.write(`\n=== ${arquivo} ===\n`);
  const r = spawnSync(process.execPath, [join(HERE, arquivo)], { stdio: 'inherit' });
  if (r.status === 0) ok++; else falharam.push(arquivo);
}

console.log(`\n${ok} passaram, ${falharam.length} falharam, de ${arquivos.length} arquivos.`);
if (falharam.length) console.log(`Falharam: ${falharam.join(', ')}`);
process.exit(falharam.length ? 1 : 0);
