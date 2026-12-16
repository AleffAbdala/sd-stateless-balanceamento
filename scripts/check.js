import { spawnSync } from 'node:child_process';
import { readdir } from 'node:fs/promises';
const files = [];
for (const dir of ['src', 'scripts', 'tests', 'public']) {
  for (const file of await readdir(dir)) if (file.endsWith('.js')) files.push(`${dir}/${file}`);
}
for (const file of files) {
  const result = spawnSync(process.execPath, ['--check', file], { encoding: 'utf8', windowsHide: true });
  if (result.status !== 0) { console.error(file, result.stderr); process.exit(1); }
}
console.log(`Sintaxe válida em ${files.length} arquivos JavaScript.`);
