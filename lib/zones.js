// Antrenman adimlarini somut watt / tempo hedefine cevirir.

export const BIKE_ZONES = [
  { id: 'z1', name: 'Z1 Toparlanma', low: 0.0, high: 0.55 },
  { id: 'z2', name: 'Z2 Dayaniklilik', low: 0.56, high: 0.75 },
  { id: 'z3', name: 'Z3 Tempo', low: 0.76, high: 0.9 },
  { id: 'z4', name: 'Z4 Esik', low: 0.91, high: 1.05 },
  { id: 'z5', name: 'Z5 VO2max', low: 1.06, high: 1.2 },
  { id: 'z6', name: 'Z6 Anaerobik', low: 1.21, high: 1.5 },
];

export function bikeZone(pct) {
  return BIKE_ZONES.find((z) => pct <= z.high) || BIKE_ZONES[BIKE_ZONES.length - 1];
}

export function watts(pct, ftp) {
  return Math.round(pct * ftp);
}

export function fmtPace(secPerUnit, unit = 'km') {
  if (!Number.isFinite(secPerUnit) || secPerUnit <= 0) return '-';
  const m = Math.floor(secPerUnit / 60);
  const s = Math.round(secPerUnit % 60);
  return `${m}:${String(s).padStart(2, '0')}/${unit}`;
}

export function fmtDur(min) {
  const h = Math.floor(min / 60);
  const m = Math.round(min % 60);
  return h ? `${h}s ${m}dk` : `${m}dk`;
}

// Adimi ekranda gosterilecek hale getirir.
export function describeStep(step, athlete) {
  if (step.kind === 'ftp') {
    const lo = watts(step.low, athlete.ftp);
    const hi = watts(step.high, athlete.ftp);
    const zone = bikeZone(step.high);
    return {
      ...step,
      powerLow: lo,
      powerHigh: hi,
      target: lo === hi ? `${lo} W` : `${lo}-${hi} W`,
      zone: zone.name,
      pctLabel: lo === hi ? `${Math.round(step.low * 100)}% FTP` : `${Math.round(step.low * 100)}-${Math.round(step.high * 100)}% FTP`,
    };
  }
  if (step.kind === 'run') {
    const fast = athlete.runPaceSec / step.high; // yuksek pct = hizli
    const slow = athlete.runPaceSec / step.low;
    return {
      ...step,
      paceFast: fast,
      paceSlow: slow,
      target: Math.abs(fast - slow) < 2 ? fmtPace(slow, 'km') : `${fmtPace(fast, 'km')} - ${fmtPace(slow, 'km')}`,
      zone: step.zoneName || '',
      pctLabel: `${Math.round(step.low * 100)}-${Math.round(step.high * 100)}% esik hizi`,
    };
  }
  if (step.kind === 'css') {
    const fast = athlete.cssSec100 / step.high;
    const slow = athlete.cssSec100 / step.low;
    return {
      ...step,
      paceFast: fast,
      paceSlow: slow,
      target: Math.abs(fast - slow) < 2 ? fmtPace(slow, '100m') : `${fmtPace(fast, '100m')} - ${fmtPace(slow, '100m')}`,
      zone: step.zoneName || '',
      pctLabel: `${Math.round(step.low * 100)}-${Math.round(step.high * 100)}% CSS`,
    };
  }
  return { ...step, target: step.note || '' };
}
