import { icon } from './icons.js';
import { escapeHtml } from './toast.js';

export function parseHHMM(str) {
  if (typeof str !== 'string') return 0;
  const [h, m] = str.split(':').map(Number);
  return (Number.isFinite(h) ? h : 0) * 60 + (Number.isFinite(m) ? m : 0);
}

export function toExtMin(hhmm, dayOffset = 0, boundaryHour = 5) {
  const base = parseHHMM(hhmm);
  if (dayOffset > 0) return base + 1440 * dayOffset;
  if (base < boundaryHour * 60) return base + 1440;
  return base;
}

export function nowExtMin(date = new Date(), boundaryHour = 5) {
  const m = date.getHours() * 60 + date.getMinutes();
  return m < boundaryHour * 60 ? m + 1440 : m;
}

export function formatNowHHMM(date = new Date()) {
  return `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`;
}

/**
 * Compute timeline state relative to current time (owl-aware across midnight).
 */
export function analyzeTimeline(plan, dayLog, now = new Date(), boundaryHour = 5) {
  const events = Array.isArray(plan?.events) ? plan.events : [];
  const curExt = nowExtMin(now, boundaryHour);

  const enriched = events.map((ev) => {
    const startExt = toExtMin(ev.time, ev.dayOffset || 0, boundaryHour);
    const endExt = ev.endTime
      ? toExtMin(ev.endTime, ev.dayOffset || 0, boundaryHour)
      : startExt + (ev.type === 'classes' ? 90 : 30);
    const done = Boolean(ev.mealKey && dayLog?.[ev.mealKey]);
    const isCurrent = curExt >= startExt - 15 && curExt <= endExt;
    const isPast = !isCurrent && curExt > endExt;
    return { ...ev, startExt, endExt, done, isCurrent, isPast };
  });

  const dinnerEv = enriched.find((e) => e.type === 'dinner');
  const kitchenEv = enriched.find((e) => e.type === 'kitchenClosed');
  const sleepEv = enriched.find((e) => e.type === 'sleep');

  const afterDinner = Boolean(
    (dinnerEv && (dinnerEv.done || curExt >= dinnerEv.startExt)) ||
    (kitchenEv && curExt >= kitchenEv.startExt - 60)
  );
  const afterKitchenClosed = Boolean(kitchenEv && curExt >= kitchenEv.startExt);
  const nearSleep = Boolean(sleepEv && curExt >= sleepEv.startExt - 120);

  // Pick Focus ("Сейчас / Дальше") event: active uncompleted, or next upcoming uncompleted, or last event
  let focusEvent =
    enriched.find((e) => e.isCurrent && !e.done) ||
    enriched.find((e) => !e.isPast && !e.done) ||
    enriched.find((e) => !e.isPast) ||
    enriched[enriched.length - 1] ||
    null;

  // Insert index for the "now" marker
  let nowInsertIndex = enriched.length;
  for (let i = 0; i < enriched.length; i++) {
    if (curExt < enriched[i].startExt) {
      nowInsertIndex = i;
      break;
    }
  }

  return {
    events: enriched,
    curExt,
    nowLabel: formatNowHHMM(now),
    nowInsertIndex,
    focusEvent,
    afterDinner,
    afterKitchenClosed,
    nearSleep,
  };
}

function actionForEvent(ev) {
  if (!ev) return null;
  if (ev.type === 'lunch') {
    if (ev.place === 'canteen') {
      return { label: 'Гайд по столовой', action: 'open-lunch' };
    }
    if (ev.place === 'pyaterochka' || ev.place === 'lunchbox') {
      return { label: 'Наборы на обед', action: 'open-lunch' };
    }
    return { label: 'Собрать тарелку', action: 'open-home-lunch' };
  }
  if (ev.type === 'dinner') {
    return { label: 'Идеи на ужин', action: 'open-home-dinner' };
  }
  if (ev.type === 'breakfast') {
    return { label: 'Идеи завтрака', action: 'open-home-breakfast' };
  }
  if (ev.type === 'shop') {
    return { label: 'Корзина домой', action: 'open-wayhome' };
  }
  if (ev.type === 'kitchenClosed') {
    return { label: 'Хочу есть', action: 'open-craving' };
  }
  return null;
}

export function renderFocusCardHtml(state, { suppressCravingCta = false } = {}) {
  const ev = state.focusEvent;
  if (!ev) return '';

  const isNow = ev.isCurrent;
  const label = isNow ? 'Сейчас' : 'Дальше';
  const timeRange = ev.endTime ? `${ev.time}–${ev.endTime}` : ev.time;
  const rawCta = actionForEvent(ev);
  const cta = suppressCravingCta && rawCta?.action === 'open-craving' ? null : rawCta;

  return `
    <section class="focus-card ${ev.urgent ? 'is-urgent' : ''}" aria-label="${label}: ${escapeHtml(ev.title)}">
      <div class="focus-meta">
        <span class="focus-pill">
          <span class="dot" style="background:${ev.urgent ? 'var(--warning)' : 'var(--accent)'}"></span>
          <span>${label}</span>
        </span>
        <span class="t-caption t-num" style="font-weight:500">${escapeHtml(timeRange)}</span>
      </div>
      <div class="stack-2" style="gap:4px">
        <h2 class="t-title" style="font-size:1.1875rem">${escapeHtml(ev.title)}</h2>
        <p class="t-subhead">${escapeHtml(ev.text)}</p>
      </div>
      ${
        ev.mealKey || cta
          ? `
        <div class="row" style="flex-wrap:wrap;gap:8px">
          ${
            ev.mealKey
              ? `
            <button type="button" class="btn btn-primary btn-sm" data-tl-toggle="${ev.mealKey}" aria-pressed="${ev.done}">
              ${icon('check', { size: 16 })}
              <span>${ev.done ? 'Отмечено' : 'Отметить'}</span>
            </button>
          `
              : ''
          }
          ${
            cta
              ? `<button type="button" class="btn btn-secondary btn-sm" data-tl-action="${cta.action}">${escapeHtml(cta.label)}</button>`
              : ''
          }
        </div>
      `
          : ''
      }
    </section>
  `;
}

export function renderTimelineHtml(state) {
  const { events, nowInsertIndex, nowLabel } = state;
  if (!events.length) return '';

  const rows = [];
  const markerHtml = `
    <div class="timeline-now-marker" aria-label="Текущее время ${nowLabel}">
      <span class="timeline-now-time">${nowLabel}</span>
      <span class="timeline-now-dot" aria-hidden="true"></span>
      <span class="timeline-now-line" aria-hidden="true"></span>
    </div>
  `;

  events.forEach((ev, idx) => {
    if (idx === nowInsertIndex) {
      rows.push(markerHtml);
    }

    const classes = ['timeline-item'];
    if (ev.isPast) classes.push('is-past');
    if (ev.isCurrent) classes.push('is-current');
    if (ev.done) classes.push('is-done');
    if (ev.urgent && !ev.done && !ev.isPast) classes.push('is-urgent');

    const timeLabel = ev.endTime ? `${ev.time}` : ev.time;
    const endSub = ev.endTime ? `до ${ev.endTime}` : '';
    const cta = actionForEvent(ev);

    let rightControl = '';
    if (ev.mealKey) {
      rightControl = `
        <button
          type="button"
          class="timeline-action"
          data-tl-toggle="${ev.mealKey}"
          aria-pressed="${ev.done}"
          aria-label="Отметить: ${escapeHtml(ev.title)}"
        >
          <span class="check-circle" style="${ev.done ? 'background:var(--accent);border-color:var(--accent);color:var(--on-accent)' : ''}">
            ${icon('check', { size: 14, strokeWidth: 2.2 })}
          </span>
        </button>
      `;
    } else if (cta) {
      rightControl = `
        <button
          type="button"
          class="timeline-action icon-btn"
          data-tl-action="${cta.action}"
          aria-label="${escapeHtml(cta.label)}"
        >
          ${icon('chevronRight', { size: 18 })}
        </button>
      `;
    } else {
      rightControl = `<div style="width:4px"></div>`;
    }

    rows.push(`
      <div class="${classes.join(' ')}">
        <div class="timeline-time">
          <div>${escapeHtml(timeLabel)}</div>
          ${endSub ? `<div class="t-caption" style="font-size:0.6875rem">${escapeHtml(endSub)}</div>` : ''}
        </div>
        <div class="timeline-rail" aria-hidden="true">
          <span class="timeline-node"></span>
        </div>
        <div class="timeline-body">
          <div class="timeline-title">${escapeHtml(ev.title)}</div>
          <p class="t-caption">${escapeHtml(ev.text)}</p>
        </div>
        ${rightControl}
      </div>
    `);
  });

  if (nowInsertIndex >= events.length) {
    rows.push(markerHtml);
  }

  return `
    <section class="stack-2" aria-label="Лента дня">
      <div class="row-between">
        <h2 class="section-label" style="margin:0">Лента дня</h2>
        <button type="button" class="btn btn-ghost btn-sm" id="btn-open-schedule" style="min-height:44px;padding:0 6px;font-size:0.8125rem">Расписание</button>
      </div>
      <div class="timeline-card">
        <div class="timeline-list">
          ${rows.join('')}
        </div>
      </div>
    </section>
  `;
}
