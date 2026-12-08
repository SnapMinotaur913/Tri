// Kalori dengesi: baz metabolizma + antrenman yakimi - alim.

export function bmr(a) {
  const base = 10 * a.weightKg + 6.25 * a.heightCm - 5 * a.age;
  return Math.round(a.sex === 'f' ? base - 161 : base + 5);
}

// Gunluk hareket carpani: planlanan antrenman saati arttikca yukselir.
export function activityFactor(plannedHours) {
  return Math.min(1.9, 1.32 + plannedHours * 0.03);
}

export function tdee(a, plannedHours) {
  return Math.round(bmr(a) * activityFactor(plannedHours));
}

export function dayCalories({ settings, activities, logs, plan }, date) {
  const a = settings.athlete;
  const dayActs = activities.filter((x) => x.date === date);
  const burn = dayActs.reduce((s, x) => s + (x.kcal || 0), 0);

  // O gun planlanan antrenman suresi baz carpani yukseltir.
  let plannedMin = 0;
  for (const w of plan?.weeks || []) {
    if (w.monday > date) break;
    for (const s of w.sessions) if (s.date === date) plannedMin += s.minutes;
  }
  const log = logs[date] || {};
  const intake = Number(log.kcalIn) || 0;
  const bmrVal = bmr(a);
  const burnTotal = tdee(a, plannedMin / 60) + burn;
  return {
    date,
    bmr: bmrVal,
    burn,
    activities: dayActs.length,
    intake,
    net: intake - burnTotal,
    target: burnTotal,
    weightKg: log.weightKg || null,
    meals: log.meals || [],
  };
}

export function weeklySummary({ settings, activities, plan }, monday) {
  const days = Array.from({ length: 7 }, (_, i) => {
    const d = new Date(monday + 'T12:00:00Z');
    d.setUTCDate(d.getUTCDate() + i);
    return d.toISOString().slice(0, 10);
  });
  const acts = activities.filter((a) => days.includes(a.date));
  const week = plan?.weeks.find((w) => w.monday === monday);
  const planned = week ? week.sessions.length : 0;
  return {
    monday,
    planned,
    done: acts.length,
    minutes: Math.round(acts.reduce((s, a) => s + a.movingSec, 0) / 60),
    plannedMinutes: week ? week.minutes : 0,
    kcal: acts.reduce((s, a) => s + (a.kcal || 0), 0),
    bySport: ['bike', 'run', 'swim'].map((sp) => ({
      sport: sp,
      count: acts.filter((a) => a.sport === sp).length,
      minutes: Math.round(acts.filter((a) => a.sport === sp).reduce((s, a) => s + a.movingSec, 0) / 60),
    })),
  };
}
