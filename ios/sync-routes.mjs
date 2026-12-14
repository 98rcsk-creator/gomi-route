import { readFileSync, writeFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

const source = new URL('../routes.js', import.meta.url);
const target = new URL('./CollectionRoute/routes.json', import.meta.url);
const data = runInNewContext(readFileSync(source, 'utf8') + '\nROUTE_DATA', Object.create(null));
const { depot, routes } = data;
const json = JSON.stringify({ depot, routes }, null, 2) + '\n';

if (process.argv.includes('--check')) {
  if (readFileSync(target, 'utf8').replace(/\r\n/g, '\n') !== json) {
    process.stderr.write('Run node ios/sync-routes.mjs to update the iPhone route data.\n');
    process.exitCode = 1;
  }
} else {
  writeFileSync(target, json, 'utf8');
}
