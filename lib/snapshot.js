// Plan + durum ozeti. Sunucu (server.js) ve telefon uygulamasi (mobile/api-local.js)
// ortak kullanir; zwiftDir parametresi ortama gore verilir.

import { nextARace } from './plan.js';
import { BIKE_ZONES, describeStep } from './zones.js';
import { TR_RACES_2027 } from './races-tr.js';
import { ftpSuggestion } from './strava.js';
import { publicUser } from './auth.js';
import { dayCalories, weeklySummary, tdee } from './nutrition.js';
import { todayISO, diffDays, mondayOf } from './dates.js';
import { raceFueling, fuelingLines } from './fueling.js';
import { routineFor } from './strength.js';

export function decorate(plan, athlete) {
  if (!plan) return null;
  return {
    ...plan,
    weeks: plan.weeks.map((w) => ({
      ...w,
      sessions: w.sessions.map((s) => ({
        ...s,
        steps: s.steps.map((st) => describeStep(st, athlete)),
      })),
    })),
  };
}

export function markDone(plan, activities, manualDone = []) {
  if (!plan) return plan;
  for (const w of plan.weeks) {
    for (const s of w.sessions) {
      const hit = activities.find((a) => a.date === s.date && a.sport === s.sport);
      s.done = Boolean(hit) || manualDone.includes(s.id);
      s.actual = hit || null;
    }
  }
  return plan;
}

// Kullanici ertelemesi: atlanan antrenman isaretlenir, tasinan gun degisir.
// Oturum id'si sabit kaldigi icin plan yeniden uretilmedikce kayit gecerli.
// Tasinan oturum hedef haftaya tasinir; haftalik istatistikler kaymaz.
export function applyAdjustments(plan, adjustments = {}) {
  if (!plan) return plan;
  for (const w of plan.weeks) {
    for (const s of w.sessions) {
      const a = adjustments[s.id];
      if (!a) continue;
      if (a.action === 'skip') s.skipped = true;
      else if (a.action === 'move' && a.to) s.date = a.to;
    }
  }
  // Oturumlari tarihine gore haftalara dagit; plan disina tasinan eski haftasinda kalir.
  const byMonday = new Map(plan.weeks.map((w) => [w.monday, []]));
  for (const w of plan.weeks) {
    for (const s of w.sessions) (byMonday.get(mondayOf(s.date)) || byMonday.get(w.monday)).push(s);
  }
  for (const w of plan.weeks) {
    w.sessions = byMonday.get(w.monday).sort((x, y) => x.date.localeCompare(y.date));
    w.minutes = w.sessions.reduce((sum, s) => sum + s.minutes, 0);
    w.tss = w.sessions.reduce((sum, s) => sum + s.tss, 0);
  }
  return plan;
}

export function snapshot(state, zwiftDir = null) {
  const plan = markDone(
    applyAdjustments(decorate(state.plan, state.settings.athlete), state.adjustments),
    state.activities,
    state.manualDone,
  );
  const today = todayISO();
  const ra = nextARace(state.races, today);
  return {
    settings: state.settings,
    auth: { user: publicUser(state.auth) },
    checkins: state.checkins || {},
    strength: routineFor(today),
    fueling: state.races
      .filter((r) => r.date >= today)
      .map((r) => {
        const plan = raceFueling(r, state.settings.athlete);
        return { id: r.id, ...plan, lines: fuelingLines(plan) };
      }),
    races: state.races,
    plan,
    logs: state.logs,
    activities: state.activities.slice(-1000),
    tests: state.tests,
    today,
    todayCalories: dayCalories({ ...state, plan }, today),
    tdeeBase: tdee(state.settings.athlete, 0),
    thisWeek: weeklySummary({ ...state, plan }, mondayOf(today)),
    nextRace: ra ? { ...ra, days: diffDays(today, ra.date) } : null,
    zwiftDir,
    stravaConnected: Boolean(state.settings.strava.refreshToken),
    ftpSuggestion: ftpSuggestion(state.activities, state.settings.athlete.ftp),
    bikeZones: BIKE_ZONES,
    raceCalendar: TR_RACES_2027,
  };
}
