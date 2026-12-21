#!/usr/bin/env node
import { readdir, stat } from 'node:fs/promises';
import { join, isAbsolute, relative, resolve } from 'node:path';

const rawDir = process.argv[2] || 'dist';
const DIR = isAbsolute(rawDir) ? rawDir : resolve(rawDir);
const LIMIT = 25 * 1048576;

async function walk(dir) {
  const entries = await readdir(dir, { withFileTypes: true });
  const files = [];
  for (const entry of entries) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) {
      const sub = await walk(full);
      files.push(...sub);
    } else {
      const s = await stat(full);
      files.push({ path: relative(DIR, full), size: s.size });
    }
  }
  return files;
}

async function main() {
  let files;
  try {
    files = await walk(DIR);
  } catch {
    console.log(`no ${rawDir}; run npx vite build first`);
    process.exit(1);
  }

  const totalBytes = files.reduce((sum, f) => sum + f.size, 0);
  const totalMiB = (totalBytes / 1048576).toFixed(1);
  console.log(`total files=${files.length} bytes=${totalBytes} MiB=${totalMiB}`);

  const over = files.filter(f => f.size > LIMIT);
  console.log(`over25MiB=${over.length}`);
  for (const f of over) {
    console.log(`  OVER ${(f.size / 1048576).toFixed(1)} ${f.path}`);
  }

  const largest = [...files]
    .sort((a, b) => b.size - a.size)
    .slice(0, 15);
  console.log('largest:');
  for (const f of largest) {
    console.log(`  ${(f.size / 1048576).toFixed(2)} ${f.path}`);
  }

  const byExt = {};
  for (const f of files) {
    const ext = f.path.lastIndexOf('.') > -1 ? f.path.slice(f.path.lastIndexOf('.') + 1) : '(none)';
    byExt[ext] = (byExt[ext] || 0) + f.size;
  }
  const extSorted = Object.entries(byExt).sort((a, b) => b[1] - a[1]);
  console.log('by extension:');
  for (const [ext, bytes] of extSorted) {
    const count = files.filter(f => {
      const e = f.path.lastIndexOf('.') > -1 ? f.path.slice(f.path.lastIndexOf('.') + 1) : '(none)';
      return e === ext;
    }).length;
    console.log(`  ${ext} files=${count} MiB=${(bytes / 1048576).toFixed(1)}`);
  }
  process.exit(0);
}

main();
