// Zwift .zwo dosya uretimi. Guc, FTP yuzdesi olarak yazilir;
// boylece Zwift icindeki FTP degisince antrenman da otomatik uyum saglar.
// Saf JS: dosya sistemi islemleri icin zwo-fs.js'ye bakin.

const round3 = (v) => Math.round(v * 1000) / 1000;

export function safeName(s) {
  return s
    .replace(/[çÇ]/g, 'c').replace(/[ğĞ]/g, 'g').replace(/[ıİ]/g, 'i')
    .replace(/[öÖ]/g, 'o').replace(/[şŞ]/g, 's').replace(/[üÜ]/g, 'u')
    .replace(/[^a-zA-Z0-9-_]+/g, '_')
    .replace(/_+/g, '_')
    .slice(0, 70);
}

export function stepToXml(step) {
  const dur = Math.max(1, Math.round(step.minutes * 60));
  if (step.ramp) {
    return `    <Warmup Duration="${dur}" PowerLow="${round3(step.low)}" PowerHigh="${round3(step.high)}"/>`;
  }
  const p = round3((step.low + step.high) / 2);
  return `    <SteadyState Duration="${dur}" Power="${p}"/>`;
}

export function toZwo(session) {
  const body = session.steps.map(stepToXml).join('\n');
  return `<?xml version="1.0" encoding="UTF-8"?>
<workout_file>
  <author>Tri Plan</author>
  <name>${escapeXml(session.title)} - ${session.date}</name>
  <description>${escapeXml(description(session))}</description>
  <sportType>bike</sportType>
  <tags><tag name="tri-plan"/></tags>
  <workout>
${body}
  </workout>
</workout_file>
`;
}

function description(s) {
  return s.steps.map((st) => `${st.name} ${Math.round(st.minutes)}dk`).join(' | ');
}

function escapeXml(s) {
  return String(s).replace(/[<>&"']/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;', "'": '&apos;' }[c]));
}
