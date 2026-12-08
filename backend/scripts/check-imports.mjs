// Offline sanity check: every relative import resolves to a file and every named import is actually exported.
// Catches typos and missing exports without needing MongoDB or node_modules.  Run: npm run check
import { readdirSync, readFileSync, statSync, existsSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const files = [];
(function walk(dir) {
  for (const name of readdirSync(dir)) {
    if (name === 'node_modules') continue;
    const p = join(dir, name);
    statSync(p).isDirectory() ? walk(p) : p.endsWith('.js') || p.endsWith('.mjs') ? files.push(p) : 0;
  }
})(join(root, 'src'));

const exportsOf = (src) => {
  const names = new Set();
  for (const m of src.matchAll(/export\s+(?:async\s+)?(?:function\*?|const|let|class)\s+([A-Za-z0-9_$]+)/g)) names.add(m[1]);
  for (const m of src.matchAll(/export\s*\{([^}]+)\}(?!\s*from)/g)) m[1].split(',').forEach((s) => names.add(s.trim().split(/\s+as\s+/).pop()));
  for (const m of src.matchAll(/export\s*\{([^}]+)\}\s*from/g)) m[1].split(',').forEach((s) => names.add(s.trim().split(/\s+as\s+/).pop()));
  if (/export\s+default/.test(src)) names.add('default');
  return names;
};

let problems = 0;
for (const file of files) {
  const src = readFileSync(file, 'utf8');
  for (const m of src.matchAll(/^import\s+([^;]*?)\s+from\s+['"](\.[^'"]+)['"]/gm)) {
    const target = resolve(dirname(file), m[2]);
    if (!existsSync(target)) { console.error(`✘ ${file.replace(root + '/', '')}: cannot resolve ${m[2]}`); problems++; continue; }
    const available = exportsOf(readFileSync(target, 'utf8'));
    const clause = m[1];
    const named = clause.match(/\{([^}]*)\}/)?.[1] ?? '';
    for (const n of named.split(',').map((s) => s.trim().split(/\s+as\s+/)[0]).filter(Boolean)) {
      if (!available.has(n)) { console.error(`✘ ${file.replace(root + '/', '')}: '${n}' is not exported by ${m[2]}`); problems++; }
    }
    if (/^[A-Za-z_$]/.test(clause) && !available.has('default')) { console.error(`✘ ${file.replace(root + '/', '')}: ${m[2]} has no default export`); problems++; }
  }
}
console.log(problems ? `\n${problems} problem(s)` : `✔ ${files.length} files: all relative imports resolve and all named imports exist`);
process.exit(problems ? 1 : 0);
