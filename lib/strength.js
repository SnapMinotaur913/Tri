// Ekipmansiz kuvvet ve mobilite rutinleri. Hafta gunune gore bir rutin doner.

export const ROUTINES = [
  {
    id: 'a',
    name: 'Kuvvet A · Kalça ve core',
    minutes: 20,
    exercises: [
      { name: 'Kalça köprüsü', dose: '3 × 12' },
      { name: 'Plank', dose: '3 × 40 sn' },
      { name: 'Yan plank', dose: '2 × 30 sn / yan' },
      { name: 'Squat (vücut ağırlığı)', dose: '3 × 15' },
      { name: 'Dead bug', dose: '3 × 10 / yan' },
    ],
  },
  {
    id: 'b',
    name: 'Kuvvet B · Tek bacak',
    minutes: 22,
    exercises: [
      { name: 'Bulgar split squat', dose: '3 × 8 / bacak' },
      { name: 'Tek bacak deadlift', dose: '3 × 8 / bacak' },
      { name: 'Step-up', dose: '3 × 10 / bacak' },
      { name: 'Calf raise', dose: '3 × 15' },
      { name: 'Kuş-köpek', dose: '2 × 10 / yan' },
    ],
  },
  {
    id: 'm',
    name: 'Mobilite · 12 dk',
    minutes: 12,
    exercises: [
      { name: 'Kalça fleksörü açma', dose: '2 × 40 sn / yan' },
      { name: 'Hamstring germe', dose: '2 × 40 sn / yan' },
      { name: 'Torakal rotasyon', dose: '2 × 8 / yan' },
      { name: 'Ayak bileği duvar testi', dose: '2 × 10 / yan' },
      { name: 'Çocuk pozu', dose: '2 × 45 sn' },
    ],
  },
];

// Pazartesi A, salı mobilite, çarşamba B, perşembe mobilite,
// cuma A, cumartesi B, pazar dinlenme.
const BY_DAY = { 1: 'a', 2: 'm', 3: 'b', 4: 'm', 5: 'a', 6: 'b', 0: null };

export function routineFor(dateISO) {
  const dow = new Date(dateISO + 'T12:00:00Z').getUTCDay();
  const id = BY_DAY[dow];
  return id ? ROUTINES.find((r) => r.id === id) : null;
}
