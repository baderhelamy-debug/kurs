import {
  todayISO,
  mondayOf,
  getWeekSchedule,
  setSchedule,
  copyWeek,
} from '../core/store.js';
import { icon } from './icons.js';
import { navigate } from './router.js';
import { showToast, escapeHtml } from './toast.js';

const DAY_NAMES = ['Понедельник', 'Вторник', 'Среда', 'Четверг', 'Пятница', 'Суббота', 'Воскресенье'];

function addDaysISO(iso, delta) {
  const [y, m, d] = iso.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + delta));
  return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}-${String(dt.getUTCDate()).padStart(2, '0')}`;
}

function formatShort(iso) {
  const [y, m, d] = iso.split('-').map(Number);
  return new Intl.DateTimeFormat('ru-RU', { day: 'numeric', month: 'short' }).format(new Date(y, m - 1, d));
}

let weekOffset = 0; // 0 = current week, 1 = next week

export function renderSchedule(container) {
  const today = todayISO();
  const baseMonday = mondayOf(today);
  const activeMonday = addDaysISO(baseMonday, weekOffset * 7);
  const prevMonday = addDaysISO(activeMonday, -7);
  const activeSunday = addDaysISO(activeMonday, 6);
  const week = getWeekSchedule(activeMonday);

  container.innerHTML = `
    <div class="screen-view stack-5">
      <header class="page-header">
        <div class="stack-3">
          <div class="row-between">
            <button type="button" class="icon-btn" id="sched-back" aria-label="Назад">${icon('chevronLeft', { size: 22 })}</button>
            <div style="flex:1">
              <p class="page-date">${escapeHtml(formatShort(activeMonday))} — ${escapeHtml(formatShort(activeSunday))}</p>
              <h1 class="t-title">Расписание недели</h1>
            </div>
          </div>

          <div class="segmented" role="tablist" aria-label="Выбор недели">
            <button type="button" class="segmented-btn" role="tab" data-week-offset="0" aria-selected="${weekOffset === 0}">Эта неделя</button>
            <button type="button" class="segmented-btn" role="tab" data-week-offset="1" aria-selected="${weekOffset === 1}">Следующая</button>
          </div>
        </div>
      </header>

      <div class="row" style="gap:8px;flex-wrap:wrap">
        <button type="button" class="btn btn-secondary btn-sm" style="flex:1 1 160px;white-space:normal;text-align:center" id="btn-copy-prev-week">
          ${icon('copy', { size: 16 })}
          <span>Как прошлая неделя</span>
        </button>
        ${
          weekOffset === 0
            ? `<button type="button" class="btn btn-ghost btn-sm" style="flex:1 1 150px;white-space:normal;text-align:center" id="btn-today-changed">Сегодня поменялось</button>`
            : ''
        }
      </div>

      <section class="list-group" aria-label="Дни недели">
        ${week
          .map((day, idx) => {
            const isToday = day.date === today;
            const isCollege = day.type === 'college';
            const isOff = day.type === 'off';
            const startVal = day.start || '08:30';
            const endVal = day.end || '14:00';

            return `
              <div class="schedule-day-row ${isToday ? 'is-today' : ''}" data-day-row="${day.date}">
                <div class="row-between">
                  <div class="stack-2" style="gap:2px">
                    <span class="t-body" style="font-weight:500">
                      ${DAY_NAMES[idx]}${isToday ? ' · сегодня' : ''}
                    </span>
                    <span class="t-caption">${escapeHtml(formatShort(day.date))}</span>
                  </div>
                  <div class="schedule-type-group" role="group" aria-label="${DAY_NAMES[idx]}">
                    <button
                      type="button"
                      class="schedule-pill"
                      data-set-type="college"
                      data-date="${day.date}"
                      aria-pressed="${isCollege}"
                    >Пары</button>
                    <button
                      type="button"
                      class="schedule-pill"
                      data-set-type="off"
                      data-date="${day.date}"
                      aria-pressed="${isOff}"
                    >Нет пар</button>
                  </div>
                </div>

                ${
                  isCollege
                    ? `
                  <div class="time-pair-grid">
                    <div class="field" style="gap:4px">
                      <label class="t-caption" for="st-${day.date}">Начало</label>
                      <input
                        id="st-${day.date}"
                        type="time"
                        class="time-input"
                        style="width:100%"
                        data-sched-time="start"
                        data-date="${day.date}"
                        value="${escapeHtml(startVal)}"
                      >
                    </div>
                    <div class="field" style="gap:4px">
                      <label class="t-caption" for="en-${day.date}">Конец</label>
                      <input
                        id="en-${day.date}"
                        type="time"
                        class="time-input"
                        style="width:100%"
                        data-sched-time="end"
                        data-date="${day.date}"
                        value="${escapeHtml(endVal)}"
                      >
                    </div>
                  </div>
                `
                    : ''
                }
              </div>
            `;
          })
          .join('')}
      </section>

      <p class="t-caption" style="padding:0 4px">
        Все изменения сохраняются сразу и автоматически перестраивают ленту дня, время подъёма и стратегию обеда.
      </p>
    </div>
  `;

  container.querySelector('#sched-back').addEventListener('click', () => {
    navigate('today');
  });

  container.querySelectorAll('[data-week-offset]').forEach((btn) => {
    btn.addEventListener('click', () => {
      weekOffset = Number(btn.dataset.weekOffset) || 0;
      renderSchedule(container);
    });
  });

  container.querySelector('#btn-copy-prev-week').addEventListener('click', () => {
    const prev = getWeekSchedule(prevMonday);
    const hasAny = prev.some((d) => d.type !== 'unknown');
    if (!hasAny) {
      showToast('На прошлой неделе расписание не было заполнено', { type: 'error' });
      return;
    }
    copyWeek(prevMonday, activeMonday);
    showToast('Расписание скопировано с прошлой недели');
  });

  const todayChangedBtn = container.querySelector('#btn-today-changed');
  if (todayChangedBtn) {
    todayChangedBtn.addEventListener('click', () => {
      setSchedule(today, { type: 'unknown' });
      showToast('Сегодня сброшено — выбери новый вариант');
      const row = container.querySelector(`[data-day-row="${today}"]`);
      if (row) row.scrollIntoView({ behavior: 'smooth', block: 'center' });
    });
  }

  container.querySelectorAll('[data-set-type]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const date = btn.dataset.date;
      const type = btn.dataset.setType;
      const existing = week.find((d) => d.date === date);
      if (type === 'college') {
        setSchedule(date, {
          type: 'college',
          start: existing?.start || '08:30',
          end: existing?.end || '14:00',
        });
      } else {
        setSchedule(date, { type: 'off' });
      }
    });
  });

  container.querySelectorAll('[data-sched-time]').forEach((input) => {
    input.addEventListener('change', () => {
      const date = input.dataset.date;
      const field = input.dataset.schedTime;
      const existing = week.find((d) => d.date === date) || { type: 'college', start: '08:30', end: '14:00' };
      setSchedule(date, {
        type: 'college',
        start: field === 'start' ? input.value : existing.start || '08:30',
        end: field === 'end' ? input.value : existing.end || '14:00',
      });
    });
  });
}
