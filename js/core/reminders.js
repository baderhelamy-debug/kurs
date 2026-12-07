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
