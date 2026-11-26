import { readFile, writeFile } from 'node:fs/promises';
import { randomBytes } from 'node:crypto';
const root = new URL('../', import.meta.url);
const [major, minor] = process.versions.node.split('.').map(Number);
if (major < 22 || (major === 22 && minor < 12)) {
  console.error('Use Node.js 22.12+ (Node 22 or 24 LTS recommended).');
  process.exit(1);
}
try {
  await readFile(new URL('.env', root));
  console.log('.env already exists; your settings were preserved.');
} catch (error) {
  if (error.code !== 'ENOENT') throw error;
  const example = await readFile(new URL('.env.example', root), 'utf8');
  await writeFile(
    new URL('.env', root),
    example.replace(
      'replace-with-a-random-string-at-least-32-characters-long',
      randomBytes(40).toString('hex'),
    ),
    { flag: 'wx' },
  );
  console.log('Created .env with a fresh private session secret.');
}
console.log(
  'Start MongoDB, then run npm run build and npm start. Open http://127.0.0.1:4000 in Chrome.',
);
