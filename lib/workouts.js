// Antrenman kaliplari. Her kalip adim listesi dondurur.
// Adim: { name, minutes, kind:'ftp'|'run'|'css', low, high, ramp?, note? }
// kind='ftp' -> low/high FTP yuzdesi, 'run' -> esik hizinin yuzdesi, 'css' -> CSS hizinin yuzdesi.

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

export function tssOf(steps) {
  return Math.round(steps.reduce((s, st) => s + (st.minutes / 60) * Math.pow((st.low + st.high) / 2, 2) * 100, 0));
}

function minutesOf(steps) {
  return Math.round(steps.reduce((s, st) => s + st.minutes, 0));
}

function rampUp(name, minutes, kind) {
  return { name, minutes, kind, low: 0.42, high: 0.7, ramp: true };
}

function rampDown(name, minutes, kind) {
  return { name, minutes, kind, low: 0.72, high: 0.4, ramp: true };
}

function steady(name, minutes, kind, pct, note) {
  return { name, minutes, kind, low: pct, high: pct, note };
}

// Aralik blogu: isi, tekrar, toparlanma, soguma. Kalan sureyi dayaniklilik ile doldurur.
function intervals({ total, kind, warm, cool, work, rest, pct, maxReps, name, restPct = 0.5 }) {
  const overhead = warm + cool;
  if (total < overhead + work + 5) return enduranceBlock(total, kind, 0.65);
  let reps = Math.floor((total - overhead + rest) / (work + rest));
  reps = clamp(reps, 1, maxReps);
  const steps = [rampUp('Isınma', warm, kind)];
  for (let i = 0; i < reps; i++) {
    steps.push({ name: `${name} ${i + 1}/${reps}`, minutes: work, kind, low: pct[0], high: pct[1] });
    if (i < reps - 1) steps.push(steady('Toparlanma', rest, kind, restPct));
  }
  const leftover = total - overhead - reps * work - (reps - 1) * rest;
  if (leftover >= 5) steps.push(steady('Dayaniklilik', leftover, kind, kind === 'ftp' ? 0.65 : 0.72));
  steps.push(rampDown('Soğuma', cool, kind));
  return steps;
}

function enduranceBlock(total, kind, pct) {
  const warm = clamp(Math.round(total * 0.15), 8, 20);
  const cool = clamp(Math.round(total * 0.12), 6, 15);
  const body = Math.max(5, total - warm - cool);
  return [rampUp('Isınma', warm, kind), steady('Dayaniklilik', body, kind, pct), rampDown('Soğuma', cool, kind)];
}

// ---- Bisiklet ----

export function bikeEndurance(total, pct = 0.66) {
  return { sport: 'bike', kind: 'endurance', title: 'Bisiklet - Dayanıklılık', steps: enduranceBlock(total, 'ftp', pct) };
}

export function bikeSweetSpot(total, level = 0) {
  const work = [12, 15, 18][clamp(level, 0, 2)];
  const pct = [[0.88, 0.9], [0.89, 0.91], [0.91, 0.93]][clamp(level, 0, 2)];
  return {
    sport: 'bike',
    kind: 'sweetspot',
    title: 'Bisiklet - Sweet Spot',
    steps: intervals({ total, kind: 'ftp', warm: 15, cool: 10, work, rest: 4, pct, maxReps: 5, name: 'Sweet Spot' }),
  };
}

export function bikeThreshold(total, level = 0) {
  const work = [8, 10, 12][clamp(level, 0, 2)];
  const pct = [[0.95, 0.97], [0.96, 0.98], [0.98, 1.0]][clamp(level, 0, 2)];
  return {
    sport: 'bike',
    kind: 'threshold',
    title: 'Bisiklet - Eşik',
    steps: intervals({ total, kind: 'ftp', warm: 15, cool: 10, work, rest: 4, pct, maxReps: 4, name: 'Eşik' }),
  };
}

export function bikeVo2(total, level = 0) {
  const work = [3, 4, 5][clamp(level, 0, 2)];
  const pct = [[1.1, 1.15], [1.13, 1.18], [1.15, 1.2]][clamp(level, 0, 2)];
  return {
    sport: 'bike',
    kind: 'vo2max',
    title: 'Bisiklet - VO2max',
    steps: intervals({ total, kind: 'ftp', warm: 15, cool: 10, work, rest: 3, pct, maxReps: 8, name: 'VO2max' }),
  };
}

export function bikeRecovery(total) {
  return { sport: 'bike', kind: 'recovery', title: 'Bisiklet - Toparlanma', steps: enduranceBlock(total, 'ftp', 0.52) };
}

export function bikeFtpTest() {
  return {
    sport: 'bike',
    kind: 'test',
    title: 'Bisiklet - FTP Testi (20 dk)',
    note: '20 dakika ortalama gücünü kaydet. FTP = ortalama x 0,95.',
    steps: [
      rampUp('Isınma', 15, 'ftp'),
      ...Array.from({ length: 3 }, (_, i) => ({ name: `Açıcı ${i + 1}/3`, minutes: 1, kind: 'ftp', low: 1.05, high: 1.1 })),
      steady('Serbest toparlanma', 5, 'ftp', 0.55),
      steady('20 dk test', 20, 'ftp', 1.0),
      rampDown('Soğuma', 10, 'ftp'),
    ],
  };
}

// ---- Kosu ----

export function runEasy(total, strides = false) {
  const steps = enduranceBlock(total, 'run', 0.72);
  if (strides) {
    steps.pop();
    steps.push({ name: 'Kısa açılışlar 6x20sn', minutes: 4, kind: 'run', low: 0.95, high: 1.0 });
    steps.push(rampDown('Soğuma', 6, 'run'));
  }
  return { sport: 'run', kind: 'easy', title: 'Koşu - Kolay', steps };
}

export function runLong(total) {
  return { sport: 'run', kind: 'long', title: 'Koşu - Uzun', steps: enduranceBlock(total, 'run', 0.7) };
}

export function runTempo(total, level = 0) {
  const work = [8, 10, 12][clamp(level, 0, 2)];
  const pct = [[0.85, 0.88], [0.86, 0.89], [0.87, 0.9]][clamp(level, 0, 2)];
  return {
    sport: 'run',
    kind: 'tempo',
    title: 'Koşu - Tempo',
    steps: intervals({ total, kind: 'run', warm: 12, cool: 8, work, rest: 2, pct, maxReps: 5, name: 'Tempo', restPct: 0.7 }),
  };
}

export function runThreshold(total, level = 0) {
  const work = [5, 6, 8][clamp(level, 0, 2)];
  const pct = [[0.97, 1.0], [0.98, 1.01], [0.99, 1.02]][clamp(level, 0, 2)];
  return {
    sport: 'run',
    kind: 'threshold',
    title: 'Koşu - Eşik',
    steps: intervals({ total, kind: 'run', warm: 12, cool: 8, work, rest: 2, pct, maxReps: 6, name: 'Eşik', restPct: 0.7 }),
  };
}

export function runVo2(total, level = 0) {
  const work = [2, 3, 4][clamp(level, 0, 2)];
  const pct = [[1.04, 1.07], [1.05, 1.08], [1.06, 1.09]][clamp(level, 0, 2)];
  return {
    sport: 'run',
    kind: 'vo2max',
    title: 'Koşu - VO2max',
    steps: intervals({ total, kind: 'run', warm: 14, cool: 8, work, rest: 2, pct, maxReps: 8, name: 'VO2max', restPct: 0.65 }),
  };
}

export function runBrick(total) {
  return { sport: 'run', kind: 'brick', title: 'Koşu - Brick (bisiklet sonrası)', steps: enduranceBlock(total, 'run', 0.78) };
}

export function runTest() {
  return {
    sport: 'run',
    kind: 'test',
    title: 'Koşu - Eşik Testi (30 dk)',
    note: '30 dakikada koşabildiğin en uzun mesafeyi kaydet. Eşik tempo = 30 dk ortalaması.',
    steps: [
      rampUp('Isınma', 12, 'run'),
      steady('30 dk test', 30, 'run', 1.0),
      rampDown('Soğuma', 8, 'run'),
    ],
  };
}

// ---- Yuzme ----

// Yuzme setleri metre uzerinden kurulur, sure CSS ile hesaplanir.
function swimMinutes(meters, pct, cssSec100) {
  return Math.round((meters * (cssSec100 / pct)) / 60 / 100);
}

export function swimTechnique(total, cssSec100) {
  const main = 800;
  const steps = [
    { name: 'Isınma 300m serbest', meters: 300, kind: 'css', low: 0.65, high: 0.72, minutes: swimMinutes(300, 0.68, cssSec100) },
    { name: 'Drill 4x50m + 4x50m serbest', meters: 400, kind: 'css', low: 0.7, high: 0.78, minutes: swimMinutes(400, 0.74, cssSec100) },
    { name: `Ana set 8x100m`, meters: main, kind: 'css', low: 0.78, high: 0.82, minutes: swimMinutes(main, 0.8, cssSec100) },
    { name: 'Soğuma 200m', meters: 200, kind: 'css', low: 0.6, high: 0.68, minutes: swimMinutes(200, 0.64, cssSec100) },
  ];
  const minutes = steps.reduce((s, x) => s + x.minutes, 0);
  return {
    sport: 'swim',
    kind: 'technique',
    title: 'Yüzme - Teknik',
    steps,
    note: `Hedef toplam süre ~${minutes} dk`,
  };
}

export function swimEndurance(total, cssSec100) {
  const main = 1500;
  return {
    sport: 'swim',
    kind: 'endurance',
    title: 'Yüzme - Dayanıklılık',
    steps: [
      { name: 'Isınma 400m', meters: 400, kind: 'css', low: 0.7, high: 0.75, minutes: swimMinutes(400, 0.72, cssSec100) },
      { name: 'Ana set 1500m devamlı', meters: main, kind: 'css', low: 0.78, high: 0.82, minutes: swimMinutes(main, 0.8, cssSec100) },
      { name: 'Soğuma 200m', meters: 200, kind: 'css', low: 0.6, high: 0.68, minutes: swimMinutes(200, 0.64, cssSec100) },
    ],
  };
}

export function swimCss(total, level, cssSec100) {
  const reps = [6, 8, 10][clamp(level, 0, 2)];
  return {
    sport: 'swim',
    kind: 'css',
    title: 'Yüzme - CSS Seti',
    steps: [
      { name: 'Isınma 400m', meters: 400, kind: 'css', low: 0.7, high: 0.75, minutes: swimMinutes(400, 0.72, cssSec100) },
      { name: `${reps}x100m CSS`, meters: reps * 100, kind: 'css', low: 0.98, high: 1.02, minutes: swimMinutes(reps * 100, 1.0, cssSec100) },
      { name: 'Soğuma 200m', meters: 200, kind: 'css', low: 0.6, high: 0.68, minutes: swimMinutes(200, 0.64, cssSec100) },
    ],
  };
}

export function swimThreshold(total, cssSec100) {
  return {
    sport: 'swim',
    kind: 'threshold',
    title: 'Yüzme - Eşik',
    steps: [
      { name: 'Isınma 400m', meters: 400, kind: 'css', low: 0.7, high: 0.75, minutes: swimMinutes(400, 0.72, cssSec100) },
      { name: '4x400m eşik', meters: 1600, kind: 'css', low: 1.0, high: 1.03, minutes: swimMinutes(1600, 1.01, cssSec100) },
      { name: 'Soğuma 200m', meters: 200, kind: 'css', low: 0.6, high: 0.68, minutes: swimMinutes(200, 0.64, cssSec100) },
    ],
  };
}

export function swimTest() {
  return {
    sport: 'swim',
    kind: 'test',
    title: 'Yüzme - CSS Testi (400m + 200m)',
    note: 'CSS = (400m süresi - 200m süresi) / 2, 100m başına saniye.',
    steps: [
      { name: 'Isınma 600m', meters: 600, kind: 'css', low: 0.65, high: 0.72, minutes: 11 },
      { name: '400m test', meters: 400, kind: 'css', low: 1.0, high: 1.05, minutes: 8 },
      { name: 'Serbest 300m', meters: 300, kind: 'css', low: 0.65, high: 0.7, minutes: 6 },
      { name: '200m test', meters: 200, kind: 'css', low: 1.02, high: 1.08, minutes: 4 },
    ],
  };
}

export function finalize(w) {
  const minutes = minutesOf(w.steps);
  return { ...w, minutes, tss: tssOf(w.steps) };
}
