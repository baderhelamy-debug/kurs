const REMINDER_META = {
  breakfast: {
    summary: 'Курс: завтрак',
    description: 'Пора спокойно позавтракать, чтобы вечером не накатил сильный голод.',
  },
  lunch: {
    summary: 'Курс: обед',
    description: 'Время обеда по плану: белок, овощи и сытный гарнир.',
  },
  walk: {
    summary: 'Курс: прогулка',
    description: 'Небольшая прогулка в своём темпе для дневных шагов.',
  },
  evening: {
    summary: 'Курс: итог дня',
    description: 'Отметь приёмы пищи, шаги и закрой день в приложении.',
  },
  weigh: {
    summary: 'Курс: взвешивание',
    description: 'Спокойное утреннее взвешивание до завтрака.',
  },
};

const ANCHOR_DATE = '20260101';
const WEEK_EVENT_TYPES = new Set(['breakfast', 'leave', 'lunch', 'walk', 'kitchenClosed', 'sleep']);

function escapeIcsText(text) {
  return String(text || '')
    .replace(/\\/g, '\\\\')
    .replace(/\r?\n/g, '\\n')
    .replace(/,/g, '\\,')
    .replace(/;/g, '\\;');
}

function parseTimeHHMM(str) {
  if (typeof str !== 'string') return { h: 9, m: 0 };
  const match = str.match(/^(\d{1,2}):(\d{2})$/);
  if (!match) return { h: 9, m: 0 };
  const h = Math.min(23, Math.max(0, Number(match[1])));
  const m = Math.min(59, Math.max(0, Number(match[2])));
  return { h, m };
}

function formatTimeHHMMSS(h, m) {
  return `${String(h).padStart(2, '0')}${String(m).padStart(2, '0')}00`;
}

function addMinutes(h, m, delta) {
  const total = h * 60 + m + delta;
  const wrapped = ((total % 1440) + 1440) % 1440;
  return {
    h: Math.floor(wrapped / 60),
    m: wrapped % 60,
    nextDay: total >= 1440,
  };
}

function addDaysToISOCompact(iso, deltaDays) {
  const match = typeof iso === 'string' && iso.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return ANCHOR_DATE;
  const dt = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]) + deltaDays));
  const y = dt.getUTCFullYear();
  const m = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const d = String(dt.getUTCDate()).padStart(2, '0');
  return `${y}${m}${d}`;
}

export function buildIcs(settings) {
  const reminders = settings?.reminders || {};
  const remindersOn = settings?.remindersOn || {};

  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Kurs PWA//Reminders//RU',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
  ];

  for (const key of Object.keys(REMINDER_META)) {
    if (!remindersOn[key]) continue;

    const meta = REMINDER_META[key];
    const { h, m } = parseTimeHHMM(reminders[key]);
    const end = addMinutes(h, m, 5);
    const endDate = end.nextDay ? '20260102' : ANCHOR_DATE;
    const dtStart = `${ANCHOR_DATE}T${formatTimeHHMMSS(h, m)}`;
    const dtEnd = `${endDate}T${formatTimeHHMMSS(end.h, end.m)}`;

    lines.push(
      'BEGIN:VEVENT',
      `UID:kurs-reminder-${key}@kurs.local`,
      'DTSTAMP:20260101T000000Z',
      `DTSTART:${dtStart}`,
      `DTEND:${dtEnd}`,
      'RRULE:FREQ=DAILY',
      `SUMMARY:${escapeIcsText(meta.summary)}`,
      `DESCRIPTION:${escapeIcsText(meta.description)}`,
      'BEGIN:VALARM',
      'ACTION:DISPLAY',
      `DESCRIPTION:${escapeIcsText(meta.summary)}`,
      'TRIGGER:PT0M',
      'END:VALARM',
      'END:VEVENT',
    );
  }

  lines.push('END:VCALENDAR');
  return `${lines.join('\r\n')}\r\n`;
}

export function icsDataUrl(settings) {
  return `data:text/calendar;charset=utf-8,${encodeURIComponent(buildIcs(settings))}`;
}

export function buildWeekIcs(plans) {
  const list = Array.isArray(plans) ? plans.slice(0, 7) : [];

  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Kurs PWA//WeekPlan//RU',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
  ];

  for (const plan of list) {
    if (!plan || !Array.isArray(plan.events)) continue;
    const baseDate = typeof plan.dateISO === 'string' ? plan.dateISO : '2026-01-01';
    const seenTypes = new Set();

    for (const ev of plan.events) {
      if (!ev || !WEEK_EVENT_TYPES.has(ev.type)) continue;
      if (seenTypes.has(ev.type)) continue;
      seenTypes.add(ev.type);

      const offsetDays = Number(ev.dayOffset) || 0;
      const startDateCompact = addDaysToISOCompact(baseDate, offsetDays);
      const { h, m } = parseTimeHHMM(ev.time);
      const end = addMinutes(h, m, 5);
      const endDateCompact = end.nextDay
        ? addDaysToISOCompact(baseDate, offsetDays + 1)
        : startDateCompact;

      const summary = `Курс: ${ev.title}`;
      const description = ev.text || ev.title;

      lines.push(
        'BEGIN:VEVENT',
        `UID:kurs-week-${baseDate}-${ev.type}@kurs.local`,
        'DTSTAMP:20260101T000000Z',
        `DTSTART:${startDateCompact}T${formatTimeHHMMSS(h, m)}`,
        `DTEND:${endDateCompact}T${formatTimeHHMMSS(end.h, end.m)}`,
        `SUMMARY:${escapeIcsText(summary)}`,
        `DESCRIPTION:${escapeIcsText(description)}`,
        'BEGIN:VALARM',
        'ACTION:DISPLAY',
        `DESCRIPTION:${escapeIcsText(summary)}`,
        'TRIGGER:PT0M',
        'END:VALARM',
        'END:VEVENT',
      );
    }
  }

  lines.push('END:VCALENDAR');
  return `${lines.join('\r\n')}\r\n`;
}

export function weekIcsDataUrl(plans) {
  return `data:text/calendar;charset=utf-8,${encodeURIComponent(buildWeekIcs(plans))}`;
}
