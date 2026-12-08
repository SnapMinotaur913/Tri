// Tarih yardimcilari. Tum tarihler 'YYYY-MM-DD' metni. Hafta pazartesi baslar.

export function toISO(d) {
  return d.toISOString().slice(0, 10);
}

// Gun ortasinda UTC: yaz saati kaymasini onler.
export function fromISO(iso) {
  return new Date(iso + 'T12:00:00Z');
}

export function addDays(iso, n) {
  const d = fromISO(iso);
  d.setUTCDate(d.getUTCDate() + n);
  return toISO(d);
}

export function dayOfWeek(iso) {
  // 1 = pazartesi, 7 = pazar
  return fromISO(iso).getUTCDay() || 7;
}

export function mondayOf(iso) {
  return addDays(iso, 1 - dayOfWeek(iso));
}

export function diffDays(a, b) {
  return Math.round((fromISO(b) - fromISO(a)) / 86400000);
}

export function todayISO() {
  // Yerel gun, UTC kaydirmasi olmadan
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function weekDates(monday) {
  return Array.from({ length: 7 }, (_, i) => addDays(monday, i));
}

export function monthGrid(year, month) {
  // month 0-11. 6 satir x 7 sutun, pazartesi baslangic.
  const first = new Date(Date.UTC(year, month, 1, 12));
  const start = mondayOf(toISO(first));
  return Array.from({ length: 42 }, (_, i) => addDays(start, i));
}
