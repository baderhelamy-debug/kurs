import {
  STORES,
  getProfile,
  saveProfile,
  getRoutine,
  saveRoutine,
  getPlaces,
  savePlaces,
  getWeekSchedule,
  getSchedule,
  getSleepLogs,
  getPantry,
  getSpends,
  deleteSpend,
  mondayOf,
  getSettings,
  saveSettings,
  exportData,
  importData,
  resetAll,
  todayISO,
} from '../core/store.js';
import { planDay } from '../core/engine.js';
import { icsDataUrl, weekIcsDataUrl } from '../core/reminders.js';
import { icon } from './icons.js';
import { navigate } from './router.js';
import { showToast, escapeHtml } from './toast.js';

const REMINDER_LABELS = [
  { key: 'weigh', label: 'Утреннее взвешивание' },
  { key: 'breakfast', label: 'Завтрак' },
  { key: 'lunch', label: 'Обед' },
  { key: 'walk', label: 'Прогулка' },
  { key: 'evening', label: 'Вечерняя пауза' },
];

function addDaysISO(iso, delta) {
  const [y, m, d] = iso.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + delta));
  return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}-${String(dt.getUTCDate()).padStart(2, '0')}`;
}

let confirmReset = false;

export function renderMore(container) {
  const profile = getProfile();
  if (!profile) return;

  const today = todayISO();
  const routine = getRoutine();
  const places = getPlaces();
  const settings = getSettings();
  const thisMonday = mondayOf(today);
  const spends = getSpends(thisMonday);
  const storeEntries = Object.entries(STORES);

  container.innerHTML = `
    <div class="screen-view stack-6">
      <header class="page-header">
        <div class="page-header-inner">
          <div>
            <p class="page-date">Режим, места и данные</p>
            <h1 class="t-large-title">Ещё</h1>
          </div>
        </div>
      </header>

      <section class="stack-2" aria-label="Расписание недели">
        <div class="list-group">
          <button type="button" class="list-row list-row-btn" id="more-open-schedule">
            <div class="row" style="gap:10px">
              <span class="list-row-icon">${icon('calendar', { size: 20 })}</span>
              <div class="stack-2" style="gap:2px">
                <span class="t-body" style="font-weight:500">Расписание недели</span>
                <span class="t-caption">Пары, выходные и копирование прошлой недели</span>
              </div>
            </div>
            <span class="list-row-icon">${icon('chevronRight', { size: 18 })}</span>
          </button>
        </div>
      </section>

      <section class="stack-2" aria-label="Режим и места">
        <h2 class="section-label" style="margin:0">Режим и места</h2>
        <form class="card stack-4" id="routine-places-form">
          <div class="time-pair-grid">
            <div class="field">
              <label class="field-label" for="rt-bed">Обычный отбой</label>
              <input id="rt-bed" type="time" class="input input-recessed" value="${escapeHtml(routine.bedTime)}">
            </div>
            <div class="field">
              <label class="field-label" for="rt-wake">Обычный подъём</label>
              <input id="rt-wake" type="time" class="input input-recessed" value="${escapeHtml(routine.wakeTime)}">
            </div>
            <div class="field">
              <label class="field-label" for="rt-tbed">Цель отбоя</label>
              <input id="rt-tbed" type="time" class="input input-recessed" value="${escapeHtml(routine.targetBedTime)}">
            </div>
            <div class="field">
              <label class="field-label" for="rt-twake">Цель подъёма</label>
              <input id="rt-twake" type="time" class="input input-recessed" value="${escapeHtml(routine.targetWakeTime)}">
            </div>
          </div>

          <div class="time-pair-grid">
            <div class="field">
              <label class="field-label" for="rt-commute">Дорога, мин</label>
              <input id="rt-commute" type="text" inputmode="numeric" class="input input-recessed" value="${routine.commuteMin}">
            </div>
            <div class="field">
              <label class="field-label" for="rt-walk">Пешком до ост., мин</label>
              <input id="rt-walk" type="text" inputmode="numeric" class="input input-recessed" value="${routine.walkToStopMin}">
            </div>
          </div>

          <hr class="divider">

          <div class="stack-2">
            <span class="field-label">Магазины у учёбы</span>
            <div class="chip-group">
              ${storeEntries
                .map(
                  ([id, name]) => `
                <button type="button" class="chip" data-more-college-store="${id}" aria-pressed="${places.collegeStores.includes(id)}">
                  ${places.collegeStores.includes(id) ? icon('check', { size: 15, strokeWidth: 2 }) : ''}
                  <span>${escapeHtml(name)}</span>
                </button>
              `
                )
                .join('')}
            </div>
          </div>

          <div class="stack-2">
            <span class="field-label">Магазины у дома</span>
            <div class="chip-group">
              ${storeEntries
                .map(
                  ([id, name]) => `
                <button type="button" class="chip" data-more-home-store="${id}" aria-pressed="${places.homeStores.includes(id)}">
                  ${places.homeStores.includes(id) ? icon('check', { size: 15, strokeWidth: 2 }) : ''}
                  <span>${escapeHtml(name)}</span>
                </button>
              `
                )
                .join('')}
            </div>
          </div>

          <div class="switch-row">
            <label for="more-canteen-switch" class="t-body">Столовая на учёбе</label>
            <button type="button" role="switch" id="more-canteen-switch" class="switch" aria-checked="${Boolean(places.canteen.enabled)}">
              <span class="switch-track"><span class="switch-thumb"></span></span>
            </button>
          </div>

          ${
            places.canteen.enabled
              ? `
            <div class="time-pair-grid">
              <div class="field">
                <label class="field-label" for="ct-closes">Работает до</label>
                <input id="ct-closes" type="time" class="input input-recessed" value="${escapeHtml(places.canteen.closes)}">
              </div>
              <div class="field">
                <label class="field-label" for="ct-max">Обед до, ₽</label>
                <input id="ct-max" type="text" inputmode="numeric" class="input input-recessed" value="${places.canteen.priceMax}">
              </div>
            </div>
          `
              : ''
          }

          <button type="submit" class="btn btn-primary btn-block">Сохранить режим и места</button>
        </form>
      </section>

      <section class="stack-2" aria-label="Календарь и напоминания">
        <h2 class="section-label" style="margin:0">Напоминания через Календарь</h2>

        <div class="card stack-3">
          <div class="stack-2" style="gap:2px">
            <h3 class="t-section">План этой недели в Календарь</h3>
            <p class="t-caption">Создаст разовые события на 7 дней из твоей ленты: завтрак, выход, дедлайн столовой, «кухня закрыта» и отбой.</p>
          </div>
          <button type="button" class="btn btn-primary btn-block" id="btn-export-week-ics">
            ${icon('calendar', { size: 18 })}
            <span>Добавить неделю в Календарь (.ics)</span>
          </button>
        </div>

        <div class="list-group">
          ${REMINDER_LABELS.map(
            (r) => `
            <div class="reminder-row">
              <div class="stack-2" style="gap:2px;flex:1">
                <span class="t-body">${r.label}</span>
              </div>
              <input
                type="time"
                class="time-input"
                aria-label="Время: ${r.label}"
                data-rem-time="${r.key}"
                value="${escapeHtml(settings.reminders[r.key] || '09:00')}"
              >
              <button
                type="button"
                role="switch"
                class="switch"
                aria-label="Включить: ${r.label}"
                aria-checked="${Boolean(settings.remindersOn[r.key])}"
                data-rem-toggle="${r.key}"
              >
                <span class="switch-track"><span class="switch-thumb"></span></span>
              </button>
            </div>
          `
          ).join('')}
        </div>

        <div class="card stack-3">
          <button type="button" class="btn btn-secondary btn-block" id="btn-export-ics">
            ${icon('calendar', { size: 18 })}
            <span>Ежедневные напоминания (.ics)</span>
          </button>
          <p class="t-caption">На iPhone откроется файл календаря — нажми «Добавить все». Альтернатива — тихие «Будильники» или автоматизация «Открыть URL» в «Командах».</p>
        </div>
      </section>

      ${
        spends.length > 0
          ? `
        <section class="stack-2" aria-label="Траты этой недели">
          <h2 class="section-label" style="margin:0">Траты этой недели</h2>
          <div class="list-group">
            ${[...spends]
              .reverse()
              .map(
                (s) => `
              <div class="list-row">
                <div class="stack-2" style="gap:2px">
                  <span class="t-body t-num" style="font-weight:500">${s.rub} ₽ · ${escapeHtml(s.where || 'Еда')}</span>
                  <span class="t-caption">${escapeHtml(s.date)}</span>
                </div>
                <button type="button" class="icon-btn" data-del-spend="${escapeHtml(s.id)}" aria-label="Удалить трату">
                  ${icon('trash', { size: 18 })}
                </button>
              </div>
            `
              )
              .join('')}
          </div>
        </section>
      `
          : ''
      }

      <section class="stack-2" aria-label="Профиль">
        <h2 class="section-label" style="margin:0">Профиль</h2>
        <form class="card stack-4" id="profile-edit-form">
          <div class="sex-grid" role="group" aria-label="Пол">
            <button type="button" class="sex-card" data-edit-sex="m" aria-pressed="${profile.sex === 'm'}">Парень</button>
            <button type="button" class="sex-card" data-edit-sex="f" aria-pressed="${profile.sex === 'f'}">Девушка</button>
          </div>

          <div class="summary-grid">
            <div class="field">
              <label class="field-label" for="edit-age">Возраст</label>
              <input id="edit-age" class="input input-recessed" type="text" inputmode="numeric" value="${profile.age}">
            </div>
            <div class="field">
              <label class="field-label" for="edit-height">Рост, см</label>
              <input id="edit-height" class="input input-recessed" type="text" inputmode="numeric" value="${profile.heightCm}">
            </div>
            <div class="field">
              <label class="field-label" for="edit-goal">Цель, кг</label>
              <input id="edit-goal" class="input input-recessed" type="text" inputmode="decimal" value="${profile.goalWeightKg}">
            </div>
            <div class="field">
              <label class="field-label" for="edit-budget">Обед, ₽</label>
              <input id="edit-budget" class="input input-recessed" type="text" inputmode="numeric" value="${profile.dailyBudgetRub}">
            </div>
          </div>

          <div class="field">
            <label class="field-label" for="edit-steps">Базовые шаги в день</label>
            <input id="edit-steps" class="input input-recessed" type="text" inputmode="numeric" value="${profile.baselineSteps}">
          </div>

          <button type="submit" class="btn btn-primary btn-block">Сохранить профиль</button>
        </form>
      </section>

      <section class="stack-2" aria-label="Бэкап данных">
        <h2 class="section-label" style="margin:0">Резервная копия</h2>
        <div class="list-group">
          <button type="button" class="list-row list-row-btn" id="btn-export-json">
            <span class="t-body">Экспортировать данные (JSON)</span>
            <span class="list-row-icon">${icon('download', { size: 18 })}</span>
          </button>
          <button type="button" class="list-row list-row-btn" id="btn-import-json">
            <span class="t-body">Импортировать данные (JSON)</span>
            <span class="list-row-icon">${icon('upload', { size: 18 })}</span>
          </button>
        </div>
        <input type="file" id="import-file-input" accept="application/json,.json" hidden>

        <div class="card stack-3" style="margin-top:4px">
          ${
            confirmReset
              ? `
            <p class="t-subhead" style="color:var(--danger)">Удалить профиль, историю веса, шаги, расписание и продукты без возврата?</p>
            <div class="row">
              <button type="button" class="btn btn-danger-ghost btn-sm" style="flex:1" id="btn-reset-confirm">Да, сбросить</button>
              <button type="button" class="btn btn-secondary btn-sm" style="flex:1" id="btn-reset-cancel">Отмена</button>
            </div>
          `
              : `
            <button type="button" class="btn btn-danger-ghost btn-block" id="btn-reset-ask">Сбросить все данные</button>
          `
          }
        </div>
      </section>

      <section class="stack-2" aria-label="О приложении">
        <h2 class="section-label" style="margin:0">О приложении и важное предупреждение</h2>
        <div class="disclaimer-box stack-2">
          <p><strong>Курс</strong> — спокойный личный дневник привычек и ориентиров питания. Все данные хранятся только в твоём браузере и не отправляются на сервер.</p>
          <p>Приложение не является медицинским изделием и не заменяет консультацию врача. Обязательно обратись к врачу, если заметишь любой из этих признаков:</p>
          <ul class="disclaimer-list">
            <li>резкая потеря веса без усилий, сильная слабость, головокружение или обмороки</li>
            <li>постоянная тревога вокруг еды, желание вызывать рвоту или жёсткие срывы</li>
            <li>болезненные ощущения в животе, отёки, перебои в сердце или одышка</li>
            <li>хронические заболевания (диабет, болезни ЖКТ, щитовидной железы) или возраст до 18 лет при выраженном лишнем весе</li>
          </ul>
        </div>
      </section>
    </div>
  `;

  container.querySelector('#more-open-schedule').addEventListener('click', () => {
    navigate('schedule');
  });

  // College & Home stores toggles save immediately
  container.querySelectorAll('[data-more-college-store]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = btn.dataset.moreCollegeStore;
      const cur = getPlaces();
      const set = new Set(cur.collegeStores);
      if (set.has(id)) set.delete(id);
      else set.add(id);
      savePlaces({ ...cur, collegeStores: [...set] });
    });
  });

  container.querySelectorAll('[data-more-home-store]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = btn.dataset.moreHomeStore;
      const cur = getPlaces();
      const set = new Set(cur.homeStores);
      if (set.has(id)) set.delete(id);
      else set.add(id);
      savePlaces({ ...cur, homeStores: [...set] });
    });
  });

  container.querySelector('#more-canteen-switch').addEventListener('click', () => {
    const cur = getPlaces();
    savePlaces({ ...cur, canteen: { ...cur.canteen, enabled: !cur.canteen.enabled } });
  });

  container.querySelector('#routine-places-form').addEventListener('submit', (e) => {
    e.preventDefault();
    const commuteMin = Number(container.querySelector('#rt-commute').value);
    const walkToStopMin = Number(container.querySelector('#rt-walk').value);
    if (!Number.isFinite(commuteMin) || commuteMin < 0 || commuteMin > 240) {
      showToast('Проверь время дороги (0–240 мин)', { type: 'error' });
      return;
    }
    if (!Number.isFinite(walkToStopMin) || walkToStopMin < 0 || walkToStopMin > 120) {
      showToast('Проверь минуты пешком (0–120 мин)', { type: 'error' });
      return;
    }
    saveRoutine({
      bedTime: container.querySelector('#rt-bed').value || routine.bedTime,
      wakeTime: container.querySelector('#rt-wake').value || routine.wakeTime,
      targetBedTime: container.querySelector('#rt-tbed').value || routine.targetBedTime,
      targetWakeTime: container.querySelector('#rt-twake').value || routine.targetWakeTime,
      commuteMin: Math.round(commuteMin),
      walkToStopMin: Math.round(walkToStopMin),
    });
    const curPlaces = getPlaces();
    const closesEl = container.querySelector('#ct-closes');
    const maxEl = container.querySelector('#ct-max');
    if (closesEl || maxEl) {
      savePlaces({
        ...curPlaces,
        canteen: {
          ...curPlaces.canteen,
          closes: closesEl ? closesEl.value || curPlaces.canteen.closes : curPlaces.canteen.closes,
          priceMax: maxEl ? Math.max(0, Math.round(Number(maxEl.value) || curPlaces.canteen.priceMax)) : curPlaces.canteen.priceMax,
        },
      });
    }
    showToast('Режим и места сохранены');
  });

  container.querySelector('#btn-export-week-ics').addEventListener('click', () => {
    const week = getWeekSchedule(thisMonday);
    const curRoutine = getRoutine();
    const curPlaces = getPlaces();
    const sleepLogs = getSleepLogs();
    const pantryIds = getPantry();
    const plans = week.map((day) => {
      const nextDate = addDaysISO(day.date, 1);
      return planDay({
        dateISO: day.date,
        profile,
        routine: curRoutine,
        places: curPlaces,
        schedule: day,
        tomorrowSchedule: getSchedule(nextDate),
        sleepLogs,
        pantryIds,
      });
    });
    const url = weekIcsDataUrl(plans);
    const a = document.createElement('a');
    a.href = url;
    a.download = `kurs-week-${thisMonday}.ics`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    showToast('Файл недели для Календаря подготовлен');
  });

  container.querySelectorAll('[data-del-spend]').forEach((btn) => {
    btn.addEventListener('click', () => {
      deleteSpend(btn.dataset.delSpend);
      showToast('Трата удалена');
    });
  });

  let editedSex = profile.sex;
  container.querySelectorAll('[data-edit-sex]').forEach((btn) => {
    btn.addEventListener('click', () => {
      editedSex = btn.dataset.editSex;
      container.querySelectorAll('[data-edit-sex]').forEach((b) => {
        b.setAttribute('aria-pressed', String(b.dataset.editSex === editedSex));
      });
    });
  });

  container.querySelector('#profile-edit-form').addEventListener('submit', (e) => {
    e.preventDefault();
    const age = Number(container.querySelector('#edit-age').value);
    const heightCm = Number(container.querySelector('#edit-height').value);
    const goalWeightKg = Number(String(container.querySelector('#edit-goal').value).replace(',', '.'));
    const dailyBudgetRub = Number(container.querySelector('#edit-budget').value);
    const baselineSteps = Number(container.querySelector('#edit-steps').value);

    if (!Number.isFinite(age) || age < 13 || age > 90) {
      showToast('Проверь возраст (13–90)', { type: 'error' });
      return;
    }
    if (!Number.isFinite(heightCm) || heightCm < 120 || heightCm > 230) {
      showToast('Проверь рост (120–230 см)', { type: 'error' });
      return;
    }
    if (!Number.isFinite(goalWeightKg) || goalWeightKg < 35 || goalWeightKg > 250) {
      showToast('Проверь целевой вес', { type: 'error' });
      return;
    }
    if (!Number.isFinite(dailyBudgetRub) || dailyBudgetRub < 0 || dailyBudgetRub > 5000) {
      showToast('Проверь бюджет на обед', { type: 'error' });
      return;
    }
    if (!Number.isFinite(baselineSteps) || baselineSteps < 0 || baselineSteps > 40000) {
      showToast('Проверь базовые шаги', { type: 'error' });
      return;
    }

    saveProfile({
      ...profile,
      sex: editedSex,
      age: Math.round(age),
      heightCm: Math.round(heightCm),
      goalWeightKg: Number(goalWeightKg.toFixed(1)),
      dailyBudgetRub: Math.round(dailyBudgetRub),
      baselineSteps: Math.round(baselineSteps),
    });
    showToast('Профиль обновлён');
  });

  container.querySelectorAll('[data-rem-time]').forEach((input) => {
    input.addEventListener('change', () => {
      const key = input.dataset.remTime;
      const next = getSettings();
      next.reminders[key] = input.value;
      saveSettings(next);
      showToast('Время обновлено');
    });
  });

  container.querySelectorAll('[data-rem-toggle]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const key = btn.dataset.remToggle;
      const next = getSettings();
      next.remindersOn[key] = !next.remindersOn[key];
      saveSettings(next);
    });
  });

  container.querySelector('#btn-export-ics').addEventListener('click', () => {
    const s = getSettings();
    const hasAny = Object.values(s.remindersOn).some(Boolean);
    if (!hasAny) {
      showToast('Включи хотя бы одно напоминание выше', { type: 'error' });
      return;
    }
    const url = icsDataUrl(s);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'kurs-reminders.ics';
    document.body.appendChild(a);
    a.click();
    a.remove();
    showToast('Файл календаря подготовлен');
  });

  container.querySelector('#btn-export-json').addEventListener('click', () => {
    const json = exportData();
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `kurs-backup-${today}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    showToast('Резервная копия сохранена');
  });

  const fileInput = container.querySelector('#import-file-input');
  container.querySelector('#btn-import-json').addEventListener('click', () => {
    fileInput.value = '';
    fileInput.click();
  });

  fileInput.addEventListener('change', async () => {
    const file = fileInput.files && fileInput.files[0];
    if (!file) return;
    try {
      const text = await file.text();
      importData(text);
      showToast('Данные восстановлены');
    } catch {
      showToast('Не удалось прочитать файл резервной копии', { type: 'error' });
    }
  });

  container.querySelector('#btn-reset-ask')?.addEventListener('click', () => {
    confirmReset = true;
    renderMore(container);
  });

  container.querySelector('#btn-reset-cancel')?.addEventListener('click', () => {
    confirmReset = false;
    renderMore(container);
  });

  container.querySelector('#btn-reset-confirm')?.addEventListener('click', () => {
    confirmReset = false;
    resetAll();
    showToast('Данные сброшены');
  });
}
