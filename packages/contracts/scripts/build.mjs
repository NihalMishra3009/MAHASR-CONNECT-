import { execSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const tsc = path.resolve(root, '../../backend/node_modules/.bin/tsc' + (process.platform === 'win32' ? '.cmd' : ''));
const tscBin = fs.existsSync(tsc) ? `"${tsc}"` : 'npx tsc';

execSync(`${tscBin} -p tsconfig.cjs.json`, { cwd: root, stdio: 'inherit' });
execSync(`${tscBin} -p tsconfig.esm.json`, { cwd: root, stdio: 'inherit' });

fs.mkdirSync(path.join(root, 'dist/cjs'), { recursive: true });
fs.mkdirSync(path.join(root, 'dist/esm'), { recursive: true });
fs.writeFileSync(path.join(root, 'dist/cjs/package.json'), JSON.stringify({ type: 'commonjs' }, null, 2));
fs.writeFileSync(path.join(root, 'dist/esm/package.json'), JSON.stringify({ type: 'module' }, null, 2));
