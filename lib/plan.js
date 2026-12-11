// Donemleme: yarislardan geriye dogru blok blok plan kurar.
// Kural: 3 yukleme haftasi + 1 toparlanma haftasi.
// Yukleme haftalarinda hacim %7 artar ve interval gucu bir kademe yukselir.
// Toparlanma haftasinda guc ayni kalir, hacim %40 duser.

import { addDays, diffDays, mondayOf, todayISO, weekDates } from './dates.js';
import * as W from './workouts.js';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

export function nextARace(races, iso) {
  return races
    .filter((r) => r.priority === 'A' && diffDays(iso, r.date) >= 0)
    .sort((a, b) => a.date.localeCompare(b.date))[0] || null;
}

export function phaseFor(weeksToA) {
  if (weeksToA == null) return 'base';
  if (weeksToA > 16) return 'base';
  if (weeksToA > 8) return 'build';
  if (weeksToA > 3) return 'peak';
  return 'taper';
}

// Bu haftanin yukleme kademesi: 0,1,2. Toparlanma haftasi 2'yi korur.
function levelFor(weekInBlock) {
  return weekInBlock >= 2 ? 2 : weekInBlock;
}

// Plan yeniden kurulurken baslangic haftasi korunur.
// Aksi halde yaris eklemek veya ayar kaydetmek plani bugune kaydirir.
export function regeneratePlan(state) {
  return generatePlan(state.settings, state.races, state.settings.startDate || state.plan?.start || null);
}

export function generatePlan(settings, races, from = null) {
  const start = mondayOf(from || settings.startDate || todayISO());
  const weeks = [];
  let hours = settings.weeklyHoursStart;
  let block = 0;
  let lastLoadingHours = hours;

  for (let i = 0; i < settings.planWeeks; i++) {
    const monday = addDays(start, i * 7);
    const weekInBlock = i % 4;
    // Onceki hafta A/B yarisi varsa bu hafta toparlanma olur.
    const prevRace = races
      .filter((r) => r.date >= addDays(monday, -7) && r.date < monday && r.priority !== 'C')
      .sort((a, b) => 'ABC'.indexOf(a.priority) - 'ABC'.indexOf(b.priority))[0] || null;
    const postRace = prevRace ? prevRace.priority : null;
    const recovery = weekInBlock === 3 || Boolean(postRace);
    // O hafta yaris varsa hacim dusuk kalir: A yarisi derin, B/C yarisi hafif taper.
    const race = races
      .filter((r) => r.date >= monday && r.date <= addDays(monday, 6))
      .sort((a, b) => 'ABC'.indexOf(a.priority) - 'ABC'.indexOf(b.priority))[0] || null;
    // C yarisi antrenman sayilir: hacim korunur, faz degismez.
    const phase = race && race.priority !== 'C' ? 'taper' : phaseFor(weeksToA(races, monday));
    const ra = nextARace(races, monday);
    const wta = ra ? Math.ceil(diffDays(monday, ra.date) / 7) : null;

    if (weekInBlock === 0) {
      block = Math.floor(i / 4);
      hours = settings.weeklyHoursStart * Math.pow(1.05, block);
      lastLoadingHours = hours;
    }

    let targetHours;
    if (postRace) {
      // Yaris sonrasi hafta: A yarisinda hacim yaridan fazla duser.
      targetHours = lastLoadingHours * (postRace === 'A' ? 0.45 : postRace === 'B' ? 0.55 : 0.6);
    } else if (recovery) {
      targetHours = lastLoadingHours * 0.6; // hacim %40 duser
    } else {
      targetHours = hours * (1 + 0.07 * weekInBlock);
      lastLoadingHours = targetHours;
    }
    if (race) targetHours = Math.min(targetHours, lastLoadingHours * (race.priority === 'A' ? 0.45 : race.priority === 'B' ? 0.62 : 0.85));
    else if (phase === 'taper') targetHours *= wta <= 1 ? 0.45 : 0.62;

    const level = recovery ? levelFor(2) : levelFor(weekInBlock);
    const sessions = buildWeek({
      monday,
      hours: targetHours,
      phase,
      recovery,
      level,
      weekIndex: i,
      settings,
      race,
      postRace,
    });

    weeks.push({
      index: i,
      monday,
      phase,
      recovery,
      block: block + 1,
      weekInBlock: weekInBlock + 1,
      level,
      targetHours: Math.round(targetHours * 10) / 10,
      tss: sessions.reduce((s, x) => s + x.tss, 0),
      minutes: sessions.reduce((s, x) => s + x.minutes, 0),
      race,
      postRace,
      sessions,
    });
  }

  return { generatedAt: new Date().toISOString(), start, weeks };
}

function weeksToA(races, monday) {
  const ra = nextARace(races, monday);
  return ra ? Math.ceil(diffDays(monday, ra.date) / 7) : null;
}

// Yaris sonrasi gun: kalite yerine kisa toparlanma antrenmani.
function easyAfterRace(sport, alloc, css) {
  if (sport === 'bike') return W.bikeRecovery(Math.max(30, Math.round(alloc.bike * 0.18)));
  if (sport === 'run') return W.runEasy(Math.max(20, Math.round(alloc.run * 0.15)));
  return W.swimTechnique(0, css);
}

// Haftalik iskelet. Gunler: 1=pazartesi ... 7=pazar.
// Yaris haftasinda yaris gunu bos kalir; yaris disi sporlarin hacmi azalir.
function buildWeek({ monday, hours, phase, recovery, level, weekIndex, settings, race = null, postRace = null }) {
  const d = weekDates(monday);
  const total = hours * 60;
  const sport = { bike: total * 0.46, run: total * 0.34, swim: total * 0.2 };
  // Yaris haftasi: yaris disi dayaniklilik sporlari azalir.
  // Yuzme kisa ve teknik kaldigi icin sabit kalir (toparlanma etkisi).
  if (race && race.sport === 'bike') sport.run *= 0.6;
  if (race && race.sport === 'run') sport.bike *= 0.6;
  const out = [];
  const css = settings.athlete.cssSec100;
  const add = (day, w) => {
    const date = d[day - 1];
    if (race && date === race.date) return; // yaris gunu: yarisin kendisi antrenman
    // Yaris sonrasi ayni haftadaki gunler kalite icermez.
    const work = race && date > race.date ? easyAfterRace(w.sport, sport, css) : w;
    const fin = W.finalize(work);
    out.push({ ...fin, date, id: `${date}-${fin.sport}-${out.length}` });
  };

  const testWeek = weekIndex % 8 === 3 && !recovery;

  // Sali: bisiklet kalite (test haftasinda FTP testi)
  if (testWeek) {
    add(2, W.bikeFtpTest());
  } else if (postRace) {
    add(2, W.bikeRecovery(Math.round(sport.bike * 0.3)));
  } else if (recovery) {
    add(2, W.bikeSweetSpot(Math.round(sport.bike * 0.34), 1));
  } else if (phase === 'base') {
    add(2, W.bikeSweetSpot(Math.round(sport.bike * 0.36), level));
  } else if (phase === 'peak' || phase === 'taper') {
    add(2, level % 2 === 0 ? W.bikeThreshold(Math.round(sport.bike * 0.36), level) : W.bikeVo2(Math.round(sport.bike * 0.36), level));
  } else {
    add(2, weekIndex % 2 === 0 ? W.bikeSweetSpot(Math.round(sport.bike * 0.36), level) : W.bikeVo2(Math.round(sport.bike * 0.34), level));
  }

  // Carsamba: kosu kalite (+ 3. yuzme)
  if (testWeek) {
    add(3, W.runTest());
  } else if (recovery) {
    add(3, W.runEasy(Math.round(sport.run * 0.28)));
  } else if (phase === 'base') {
    add(3, W.runTempo(Math.round(sport.run * 0.3), level));
  } else if (phase === 'peak') {
    add(3, level % 2 === 0 ? W.runThreshold(Math.round(sport.run * 0.3), level) : W.runVo2(Math.round(sport.run * 0.28), level));
  } else if (phase === 'taper') {
    add(3, W.runThreshold(Math.round(sport.run * 0.26), 1));
  } else {
    add(3, W.runThreshold(Math.round(sport.run * 0.3), level));
  }

  // Persembe: yuzme (test haftasinda CSS testi)
  if (testWeek) add(4, W.swimTest());
  else if (recovery) add(4, W.swimTechnique(0, css));
  else if (phase === 'base') add(4, W.swimTechnique(0, css));
  else add(4, W.swimCss(0, level, css));

  // Cuma: kolay bisiklet veya bos (toparlanma haftasinda bos)
  if (!recovery) add(5, W.bikeEndurance(Math.round(sport.bike * 0.26), 0.63));

  // Cumartesi: uzun bisiklet (+ brick kosu)
  const longBike = Math.round(sport.bike * (recovery ? 0.5 : 0.42));
  add(6, recovery ? W.bikeRecovery(longBike) : W.bikeEndurance(longBike, 0.68));
  if (!recovery && (phase === 'build' || phase === 'peak')) {
    add(6, W.runBrick(clamp(Math.round(sport.run * 0.12), 10, 25)));
  }

  // Pazar: uzun kosu + 2. yuzme
  add(7, recovery ? W.runEasy(Math.round(sport.run * 0.35)) : W.runLong(Math.round(sport.run * 0.42)));
  if (!recovery) add(7, W.swimEndurance(0, css));

  return out;
}
