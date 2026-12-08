import fs from 'node:fs';
import path from 'node:path';
import { defaults, merge } from './defaults.js';

export { defaults, merge };

const DIR = path.join(process.cwd(), 'data');
const FILE = path.join(DIR, 'state.json');

export function load() {
  try {
    return merge(defaults(), JSON.parse(fs.readFileSync(FILE, 'utf8')));
  } catch {
    return defaults();
  }
}

export function save(state) {
  fs.mkdirSync(DIR, { recursive: true });
  const tmp = FILE + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(state, null, 2));
  fs.renameSync(tmp, FILE);
  return state;
}
