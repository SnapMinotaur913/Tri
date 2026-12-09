// Plan + durum ozeti. Sunucu (server.js) ve telefon uygulamasi (mobile/api-local.js)
// ortak kullanir; zwiftDir parametresi ortama gore verilir.

import { nextARace } from './plan.js';
import { BIKE_ZONES, describeStep } from './zones.js';
import { TR_RACES_2027 } from './races-tr.js';
import { ftpSuggestion } from './strava.js';
import { publicUser } from './auth.js';
import { dayCalories, weeklySummary, tdee } from './nutrition.js';
import { todayISO, diffDays, mondayOf } from './dates.js';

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

export function markDone(plan, activities) {
  if (!plan) return plan;
  for (const w of plan.weeks) {
    for (const s of w.sessions) {
      const hit = activities.find((a) => a.date === s.date && a.sport === s.sport);
      s.done = Boolean(hit);
      s.actual = hit || null;
    }
  }
  return plan;
}

export function snapshot(state, zwiftDir = null) {
  const plan = markDone(decorate(state.plan, state.settings.athlete), state.activities);
  const today = todayISO();
  const ra = nextARace(state.races, today);
  return {
    settings: state.settings,
    auth: { user: publicUser(state.auth) },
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
