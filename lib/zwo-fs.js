// Zwift klasorunu bulma ve .zwo dosyalarini diske yazma.
// Sadece sunucu tarafinda kullanilir; telefon surumunde dosyalar indirilir.

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { toZwo, safeName } from './zwo.js';

// macOS Zwift klasoru: ~/Documents/Zwift/Workouts/<profil-no>
export function findZwiftDir(override) {
  if (override) return override;
  const base = path.join(os.homedir(), 'Documents', 'Zwift', 'Workouts');
  if (!fs.existsSync(base)) return null;
  const dirs = fs.readdirSync(base, { withFileTypes: true }).filter((d) => d.isDirectory() && /^\d+$/.test(d.name));
  if (dirs.length) return path.join(base, dirs[0].name);
  return base;
}

// Bisiklet antrenmanlarini .zwo olarak yazar. Ayni gun+isim varsa uzerine yazar.
export function exportWeekZwo(plan, weekIndex, dir) {
  const week = plan.weeks[weekIndex];
  if (!week) throw new Error('Hafta bulunamadi');
  fs.mkdirSync(dir, { recursive: true });
  const written = [];
  for (const s of week.sessions) {
    if (s.sport !== 'bike') continue;
    const file = path.join(dir, `TriPlan_${s.date}_${safeName(s.title)}.zwo`);
    fs.writeFileSync(file, toZwo(s));
    written.push(file);
  }
  return written;
}

export function exportRangeZwo(plan, fromIndex, toIndex, dir) {
  const files = [];
  for (let i = fromIndex; i <= toIndex && i < plan.weeks.length; i++) {
    files.push(...exportWeekZwo(plan, i, dir));
  }
  return files;
}
