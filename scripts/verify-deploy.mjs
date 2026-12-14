import {spawn} from 'node:child_process';
import {readdir} from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));

function run(command, args, label) {
  return new Promise((resolvePromise, reject) => {
    const child = spawn(command, args, {cwd: root, stdio: 'inherit', shell: process.platform === 'win32'});
    child.on('error', reject);
    child.on('close', code => {
      if (code === 0) resolvePromise();
      else reject(new Error(`${label} failed with exit code ${code}`));
    });
  });
}

const checkTargets = (await readdir(root))
  .filter(name => /^[\w-]+\.(mjs|js|cjs)$/.test(name))
  .sort();

for (const file of checkTargets) {
  await run('node', ['--check', file], `node --check ${file}`);
}

await run('node', ['verify.mjs'], 'verify.mjs');
await run('node', ['--test', 'verify-history.mjs'], 'verify-history.mjs');
await run('npm', ['run', 'build'], 'vite build');
console.log('デプロイ前の静的検証に合格しました。');