// Yaris gunu beslenme hesabi. Saf fonksiyon: sunucu ve telefon ayni sonucu alir.
// Sureler yas grubu ortalamasidir; kisiye gore degisir.

const HOURS = {
  Sprint: 1.25, Olimpik: 2.75, '70.3': 5.75, Ironman: 11.5,
  '5K': 0.4, '10K': 0.75, 'Yarı maraton': 1.75, Maraton: 3.75,
  '50 km': 1.7, '100 km': 3.4, '150 km': 5, '200 km': 6.7,
};

const CARBS = {
  Sprint: 60, Olimpik: 60, '70.3': 90, Ironman: 100,
  '5K': 30, '10K': 30, 'Yarı maraton': 60, Maraton: 60,
  '50 km': 60, '100 km': 60, '150 km': 90, '200 km': 100,
};

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

// Takvimden eklenen yarista mesafe "10K · 21K" gibi gelir: en uzun mesafe alinir.
// Kosu 10.5 km/s, patika/ultra 9 km/s, bisiklet 25 km/s ortalama.
function estimate(distance, sport) {
  const nums = String(distance).match(/\d+(?:[.,]\d+)?/g);
  const km = nums ? Math.max(...nums.map((n) => Number(n.replace(',', '.')))) : 0;
  if (!km) return null;
  const hours = sport === 'bike' ? km / 25 : sport === 'run' ? km / (km >= 42 ? 9 : 10.5) : null;
  if (!hours) return null;
  const carbsPerHour = hours < 1 ? 30 : hours < 3 ? 60 : hours < 6 ? 90 : 100;
  return { hours, carbsPerHour };
}

export function raceFueling(race, athlete = {}) {
  const weight = Number(athlete.weightKg) || 75;
  const distance = race.distance || '';
  const est = HOURS[distance] ? null : estimate(distance, race.sport);
  const hours = HOURS[distance] || est?.hours || (race.sport === 'bike' ? 3.4 : race.sport === 'run' ? 1.75 : 5.75);
  const carbsPerHour = CARBS[distance] || est?.carbsPerHour || 60;
  const fluidPerHour = Math.round(clamp(weight * 7, 400, 1000) / 50) * 50;
  const sodiumPerHour = weight > 85 ? 800 : 600;
  const totalCarbs = Math.round(carbsPerHour * hours);

  return {
    hours: Math.round(hours * 100) / 100,
    carbsPerHour,
    totalCarbs,
    gels: Math.ceil(totalCarbs / 25),
    fluidPerHour,
    sodiumPerHour,
    preCarbs: Math.round(clamp(weight * 1.5, 80, 200)),
    bottles: Math.ceil((fluidPerHour * hours) / 750),
    short: hours < 1,
  };
}

// Yaristan once 3 saat: karbonhidrat, 2 saat: su. Yaris icinde saatlik hedefler.
export function fuelingLines(plan) {
  if (plan.short) {
    return [
      'Yarıştan 3 saat önce: hafif karbonhidratlı öğün.',
      'Yarıştan 1 saat önce: 300–500 ml su. Yarışta su yeterli.',
    ];
  }
  return [
    `Yarıştan 3 saat önce: ${plan.preCarbs} g karbonhidrat (pirinç, makarna, ekmek).`,
    'Yarıştan 2 saat önce: 500 ml su. Yeni yiyecek denemeyin.',
    `Saatte ${plan.carbsPerHour} g karbonhidrat · yaklaşık ${Math.ceil(plan.carbsPerHour / 25)} jel.`,
    `Saatte ${plan.fluidPerHour} ml sıvı · ${plan.sodiumPerHour} mg sodyum.`,
    `Toplam: ${plan.totalCarbs} g karbonhidrat, ${plan.bottles} × 750 ml şişe.`,
  ];
}
