import {
  STORES,
  saveProfile,
  saveRoutine,
  savePlaces,
  setSchedule,
  addWeight,
  todayISO,
  mondayOf,
} from '../core/store.js';
import { calcTargets, stepGoal } from '../core/engine.js';
import { icon } from './icons.js';
import { escapeHtml } from './toast.js';

const SHORT_DAYS = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'];

function addDaysISO(iso, delta) {
  const [y, m, d] = iso.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + delta));
  return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}-${String(dt.getUTCDate()).padStart(2, '0')}`;
}

function isIosNonStandalone() {
  const ua = navigator.userAgent || '';
  const isIos = /iPhone|iPad|iPod/i.test(ua);
  const standalone =
    window.matchMedia('(display-mode: standalone)').matches ||
    window.navigator.standalone === true;
  return isIos && !standalone;
}

export function renderOnboarding(container, onComplete) {
  let step = 1;
  let lastRenderedStep = 0;
  const totalSteps = 8;

  const today = todayISO();
  const monday = mondayOf(today);
  const weekDates = Array.from({ length: 7 }, (_, i) => addDaysISO(monday, i));

  // Neutral defaults/empty inputs — zero personal numbers hardcoded
  const draft = {
    sex: '',
    age: '',
    heightCm: '',
    startWeightKg: '',
    goalWeightKg: '',
    baselineSteps: '',
    dailyBudgetRub: '',
    bedTime: '01:00',
    wakeTime: '09:00',
    targetBedTime: '00:00',
    targetWakeTime: '08:00',
    commuteMin: '30',
    walkToStopMin: '7',
    collegeStores: [],
    homeStores: [],
    canteenEnabled: false,
    canteenCloses: '15:00',
    canteenPriceMin: '150',
    canteenPriceMax: '250',
    weekSchedule: weekDates.map((date) => ({ date, type: 'unknown', start: '08:30', end: '14:00' })),
  };

  let errors = {};

  function parseNum(val) {
    if (val === '' || val === null || val === undefined) return NaN;
    return Number(String(val).replace(',', '.').trim());
  }

  function validateStep(currentStep) {
    errors = {};
    if (currentStep === 1) {
      if (draft.sex !== 'm' && draft.sex !== 'f') {
        errors.sex = 'Выбери вариант';
      }
      const age = parseNum(draft.age);
      if (!Number.isFinite(age) || age < 13 || age > 90) {
        errors.age = 'Укажи возраст от 13 до 90';
      }
      const height = parseNum(draft.heightCm);
      if (!Number.isFinite(height) || height < 120 || height > 230) {
        errors.heightCm = 'Укажи рост от 120 до 230 см';
      }
      const weight = parseNum(draft.startWeightKg);
      if (!Number.isFinite(weight) || weight < 35 || weight > 250) {
        errors.startWeightKg = 'Укажи вес от 35 до 250 кг';
      }
    } else if (currentStep === 2) {
      const start = parseNum(draft.startWeightKg);
      const goal = parseNum(draft.goalWeightKg);
      if (!Number.isFinite(goal) || goal < 35 || goal >= start) {
        errors.goalWeightKg = 'Укажи цель меньше текущего веса';
      } else if (goal < start * 0.7) {
        errors.goalWeightKg = 'Лучше начать с более близкой первой цели';
      }
    } else if (currentStep === 3) {
      const steps = parseNum(draft.baselineSteps);
      if (!Number.isFinite(steps) || steps < 0 || steps > 40000) {
        errors.baselineSteps = 'Укажи примерное число шагов (от 0)';
      }
      const budget = parseNum(draft.dailyBudgetRub);
      if (!Number.isFinite(budget) || budget < 0 || budget > 5000) {
        errors.dailyBudgetRub = 'Укажи бюджет на обед в рублях';
      }
    } else if (currentStep === 5) {
      const commute = parseNum(draft.commuteMin);
      const walk = parseNum(draft.walkToStopMin);
      if (!Number.isFinite(commute) || commute < 0 || commute > 240) {
        errors.commuteMin = 'Укажи время в дороге в минутах';
      }
      if (!Number.isFinite(walk) || walk < 0 || walk > 120) {
        errors.walkToStopMin = 'Укажи минуты пешком до остановки';
      }
    }
    return Object.keys(errors).length === 0;
  }

  function buildProfileObject() {
    return {
      sex: draft.sex,
      age: Math.round(parseNum(draft.age)),
      heightCm: Math.round(parseNum(draft.heightCm)),
      startWeightKg: Number(parseNum(draft.startWeightKg).toFixed(1)),
      goalWeightKg: Number(parseNum(draft.goalWeightKg).toFixed(1)),
      baselineSteps: Math.round(parseNum(draft.baselineSteps)),
      dailyBudgetRub: Math.round(parseNum(draft.dailyBudgetRub)),
      createdAt: today,
    };
  }

  function commitAll() {
    const profile = buildProfileObject();
    saveRoutine({
      bedTime: draft.bedTime || '01:00',
      wakeTime: draft.wakeTime || '09:00',
      targetBedTime: draft.targetBedTime || '00:00',
      targetWakeTime: draft.targetWakeTime || '08:00',
      commuteMin: Math.max(0, Math.round(parseNum(draft.commuteMin) || 30)),
      walkToStopMin: Math.max(0, Math.round(parseNum(draft.walkToStopMin) || 7)),
      dayBoundaryHour: 5,
    });
    savePlaces({
      collegeStores: [...draft.collegeStores],
      homeStores: [...draft.homeStores],
      canteen: {
        enabled: Boolean(draft.canteenEnabled),
        closes: draft.canteenCloses || '15:00',
        priceMin: Math.max(0, Math.round(parseNum(draft.canteenPriceMin) || 150)),
        priceMax: Math.max(0, Math.round(parseNum(draft.canteenPriceMax) || 250)),
      },
    });
    for (const d of draft.weekSchedule) {
      if (d.type === 'college') {
        setSchedule(d.date, { type: 'college', start: d.start || '08:30', end: d.end || '14:00' });
      } else if (d.type === 'off') {
        setSchedule(d.date, { type: 'off' });
      }
    }
    saveProfile(profile);
    addWeight(today, profile.startWeightKg);
    if (onComplete) onComplete();
  }

  function render() {
    const bars = Array.from({ length: totalSteps }, (_, idx) => {
      const active = idx < step ? 'is-active' : '';
      return `<div class="onboarding-step-bar ${active}"></div>`;
    }).join('');

    let bodyHtml = '';
    let secondaryActionHtml = '';

    if (step === 1) {
      bodyHtml = `
        <div class="stack-2">
          <h1 class="t-large-title">Настройка курса</h1>
          <p class="t-subhead">Данные остаются только на этом устройстве. Без регистрации и передачи куда-либо.</p>
        </div>

        <div class="stack-4">
          <div class="field">
            <span class="field-label">Пол</span>
            <div class="sex-grid" role="group" aria-label="Пол">
              <button type="button" class="sex-card" data-sex="m" aria-pressed="${draft.sex === 'm'}">Парень</button>
              <button type="button" class="sex-card" data-sex="f" aria-pressed="${draft.sex === 'f'}">Девушка</button>
            </div>
            ${errors.sex ? `<span class="field-error">${escapeHtml(errors.sex)}</span>` : ''}
          </div>

          <div class="field">
            <label class="field-label" for="ob-age">Возраст</label>
            <div class="input-wrap">
              <input id="ob-age" class="input has-unit" type="text" inputmode="numeric" placeholder="18" value="${escapeHtml(draft.age)}" aria-invalid="${Boolean(errors.age)}">
              <span class="input-unit">лет</span>
            </div>
            ${errors.age ? `<span class="field-error">${escapeHtml(errors.age)}</span>` : ''}
          </div>

          <div class="field">
            <label class="field-label" for="ob-height">Рост</label>
            <div class="input-wrap">
              <input id="ob-height" class="input has-unit" type="text" inputmode="numeric" placeholder="172" value="${escapeHtml(draft.heightCm)}" aria-invalid="${Boolean(errors.heightCm)}">
              <span class="input-unit">см</span>
            </div>
            ${errors.heightCm ? `<span class="field-error">${escapeHtml(errors.heightCm)}</span>` : ''}
          </div>

          <div class="field">
            <label class="field-label" for="ob-weight">Текущий вес</label>
            <div class="input-wrap">
              <input id="ob-weight" class="input has-unit" type="text" inputmode="decimal" placeholder="85.0" value="${escapeHtml(draft.startWeightKg)}" aria-invalid="${Boolean(errors.startWeightKg)}">
              <span class="input-unit">кг</span>
            </div>
            ${errors.startWeightKg ? `<span class="field-error">${escapeHtml(errors.startWeightKg)}</span>` : ''}
          </div>
        </div>
      `;
    } else if (step === 2) {
      const start = parseNum(draft.startWeightKg);
      const goal5 = (start * 0.95).toFixed(1);
      const goal7 = (start * 0.93).toFixed(1);
      bodyHtml = `
        <div class="stack-2">
          <h1 class="t-large-title">Первая цель</h1>
          <p class="t-subhead">Реалистичная первая ступень — минус 5–7% от старта. Когда дойдёшь до неё, можно задать следующую.</p>
        </div>

        <div class="stack-4">
          <div class="field">
            <label class="field-label" for="ob-goal">Целевой вес</label>
            <div class="input-wrap">
              <input id="ob-goal" class="input has-unit" type="text" inputmode="decimal" placeholder="${goal5}" value="${escapeHtml(draft.goalWeightKg)}" aria-invalid="${Boolean(errors.goalWeightKg)}">
              <span class="input-unit">кг</span>
            </div>
            ${errors.goalWeightKg ? `<span class="field-error">${escapeHtml(errors.goalWeightKg)}</span>` : ''}
          </div>

          <div class="stack-2">
            <span class="t-caption">Быстрый ориентир от ${start.toFixed(1)} кг</span>
            <div class="chip-group">
              <button type="button" class="chip" data-goal-preset="${goal5}">−5% · ${goal5} кг</button>
              <button type="button" class="chip" data-goal-preset="${goal7}">−7% · ${goal7} кг</button>
            </div>
          </div>
        </div>
      `;
    } else if (step === 3) {
      bodyHtml = `
        <div class="stack-2">
          <h1 class="t-large-title">Шаги и обед</h1>
          <p class="t-subhead">План подстроится под твой обычный день, без резких рывков.</p>
        </div>

        <div class="stack-4">
          <div class="field">
            <label class="field-label" for="ob-steps">Сколько шагов бывает обычно сейчас</label>
            <div class="input-wrap">
              <input id="ob-steps" class="input has-unit" type="text" inputmode="numeric" placeholder="4000" value="${escapeHtml(draft.baselineSteps)}" aria-invalid="${Boolean(errors.baselineSteps)}">
              <span class="input-unit">шаг.</span>
            </div>
            <span class="field-hint">Можно посмотреть среднее в приложении «Здоровье»</span>
            ${errors.baselineSteps ? `<span class="field-error">${escapeHtml(errors.baselineSteps)}</span>` : ''}
          </div>

          <div class="field">
            <label class="field-label" for="ob-budget">Обычный бюджет на обед</label>
            <div class="input-wrap">
              <input id="ob-budget" class="input has-unit" type="text" inputmode="numeric" placeholder="300" value="${escapeHtml(draft.dailyBudgetRub)}" aria-invalid="${Boolean(errors.dailyBudgetRub)}">
              <span class="input-unit">₽</span>
            </div>
            <span class="field-hint">Недельный ориентир посчитается автоматически (×7 дней)</span>
            ${errors.dailyBudgetRub ? `<span class="field-error">${escapeHtml(errors.dailyBudgetRub)}</span>` : ''}
          </div>
        </div>
      `;
    } else if (step === 4) {
      bodyHtml = `
        <div class="stack-2">
          <h1 class="t-large-title">Режим сна</h1>
          <p class="t-subhead">Лента дня строится от реального подъёма, а не от «завтрака в 8:00». Режим сдвигаем по 15 минут, без насилия.</p>
        </div>

        <div class="card stack-4">
          <span class="t-section">Как бывает сейчас</span>
          <div class="time-pair-grid">
            <div class="field">
              <label class="field-label" for="ob-bed">Обычно ложишься</label>
              <input id="ob-bed" type="time" class="input input-recessed" value="${escapeHtml(draft.bedTime)}">
            </div>
            <div class="field">
              <label class="field-label" for="ob-wake">Обычно встаёшь</label>
              <input id="ob-wake" type="time" class="input input-recessed" value="${escapeHtml(draft.wakeTime)}">
            </div>
          </div>

          <hr class="divider">

          <span class="t-section">К какому режиму хочешь прийти</span>
          <div class="time-pair-grid">
            <div class="field">
              <label class="field-label" for="ob-tbed">Цель отбоя</label>
              <input id="ob-tbed" type="time" class="input input-recessed" value="${escapeHtml(draft.targetBedTime)}">
            </div>
            <div class="field">
              <label class="field-label" for="ob-twake">Цель подъёма</label>
              <input id="ob-twake" type="time" class="input input-recessed" value="${escapeHtml(draft.targetWakeTime)}">
            </div>
          </div>
          <p class="t-caption">До 05:00 утра приложение считает, что продолжается вчерашний день — ночные отметки не уедут в завтра.</p>
        </div>
      `;
    } else if (step === 5) {
      const storeEntries = Object.entries(STORES);
      bodyHtml = `
        <div class="stack-2">
          <h1 class="t-large-title">Дорога и места</h1>
          <p class="t-subhead">Подскажем, когда выходить, успеваешь ли в столовую и что взять в твоих магазинах.</p>
        </div>

        <div class="stack-4">
          <div class="time-pair-grid">
            <div class="field">
              <label class="field-label" for="ob-commute">Дорога до учёбы</label>
              <div class="input-wrap">
                <input id="ob-commute" class="input has-unit" type="text" inputmode="numeric" placeholder="30" value="${escapeHtml(draft.commuteMin)}">
                <span class="input-unit">мин</span>
              </div>
              ${errors.commuteMin ? `<span class="field-error">${escapeHtml(errors.commuteMin)}</span>` : ''}
            </div>
            <div class="field">
              <label class="field-label" for="ob-walkstop">Пешком до ост.</label>
              <div class="input-wrap">
                <input id="ob-walkstop" class="input has-unit" type="text" inputmode="numeric" placeholder="7" value="${escapeHtml(draft.walkToStopMin)}">
                <span class="input-unit">мин</span>
              </div>
              ${errors.walkToStopMin ? `<span class="field-error">${escapeHtml(errors.walkToStopMin)}</span>` : ''}
            </div>
          </div>

          <div class="stack-2">
            <span class="field-label">Магазины у учёбы</span>
            <div class="chip-group">
              ${storeEntries
                .map(
                  ([id, name]) => `
                <button type="button" class="chip" data-college-store="${id}" aria-pressed="${draft.collegeStores.includes(id)}">
                  ${draft.collegeStores.includes(id) ? icon('check', { size: 15, strokeWidth: 2 }) : ''}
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
                <button type="button" class="chip" data-home-store="${id}" aria-pressed="${draft.homeStores.includes(id)}">
                  ${draft.homeStores.includes(id) ? icon('check', { size: 15, strokeWidth: 2 }) : ''}
                  <span>${escapeHtml(name)}</span>
                </button>
              `
                )
                .join('')}
            </div>
          </div>

          <div class="card stack-3">
            <div class="switch-row">
              <label for="ob-canteen-switch" class="t-body" style="font-weight:500">Есть столовая</label>
              <button type="button" role="switch" id="ob-canteen-switch" class="switch" aria-checked="${draft.canteenEnabled}">
                <span class="switch-track"><span class="switch-thumb"></span></span>
              </button>
            </div>
            ${
              draft.canteenEnabled
                ? `
              <div class="time-pair-grid">
                <div class="field">
                  <label class="field-label" for="ob-canteen-closes">Работает до</label>
                  <input id="ob-canteen-closes" type="time" class="input input-recessed" value="${escapeHtml(draft.canteenCloses)}">
                </div>
                <div class="field">
                  <label class="field-label" for="ob-canteen-max">Обед до, ₽</label>
                  <input id="ob-canteen-max" type="text" inputmode="numeric" class="input input-recessed" placeholder="250" value="${escapeHtml(draft.canteenPriceMax)}">
                </div>
              </div>
            `
                : ''
            }
          </div>
        </div>
      `;
    } else if (step === 6) {
      bodyHtml = `
        <div class="stack-2">
          <h1 class="t-large-title">Расписание недели</h1>
          <p class="t-subhead">Отметь дни с парами — или пропусти и заполни позже в любой момент.</p>
        </div>

        <div class="list-group">
          ${draft.weekSchedule
            .map(
              (day, i) => `
            <div class="schedule-day-row">
              <div class="row-between">
                <span class="t-body" style="font-weight:500">${SHORT_DAYS[i]}</span>
                <div class="schedule-type-group">
                  <button type="button" class="schedule-pill" data-ob-day="${i}" data-ob-type="college" aria-pressed="${day.type === 'college'}">Пары</button>
                  <button type="button" class="schedule-pill" data-ob-day="${i}" data-ob-type="off" aria-pressed="${day.type === 'off'}">Нет пар</button>
                </div>
              </div>
              ${
                day.type === 'college'
                  ? `
                <div class="time-pair-grid">
                  <input type="time" class="time-input" aria-label="Начало ${SHORT_DAYS[i]}" data-ob-time="start" data-ob-day="${i}" value="${escapeHtml(day.start)}">
                  <input type="time" class="time-input" aria-label="Конец ${SHORT_DAYS[i]}" data-ob-time="end" data-ob-day="${i}" value="${escapeHtml(day.end)}">
                </div>
              `
                  : ''
              }
            </div>
          `
            )
            .join('')}
        </div>
      `;
      secondaryActionHtml = `<button type="button" class="btn btn-ghost btn-block" id="ob-skip-sched">Пропустить пока</button>`;
    } else if (step === 7) {
      const profile = buildProfileObject();
      const targets = calcTargets(profile);
      const sg = stepGoal(profile, [], today);
      const lossDelta = (profile.startWeightKg - profile.goalWeightKg).toFixed(1);

      bodyHtml = `
        <div class="stack-2">
          <h1 class="t-large-title">Спокойный план готов</h1>
          <p class="t-subhead">Считать калории вручную не нужно — ориентируемся на ленту дня, тарелку, белок и шаги.</p>
        </div>

        <div class="card stack-4">
          <div class="summary-grid">
            <div class="summary-stat">
              <span class="t-caption">Первая цель</span>
              <span class="summary-stat-val">${profile.goalWeightKg} кг</span>
              <span class="t-caption">−${lossDelta} кг от старта</span>
            </div>
            <div class="summary-stat">
              <span class="t-caption">Спокойный темп</span>
              <span class="summary-stat-val">${targets.weeklyLossKg[0]}–${targets.weeklyLossKg[1]} кг</span>
              <span class="t-caption">в неделю</span>
            </div>
            <div class="summary-stat">
              <span class="t-caption">Шаг на старте</span>
              <span class="summary-stat-val">${sg.goal.toLocaleString('ru-RU')}</span>
              <span class="t-caption">шагов в день</span>
            </div>
            <div class="summary-stat">
              <span class="t-caption">Бюджет недели</span>
              <span class="summary-stat-val">${(profile.dailyBudgetRub * 7).toLocaleString('ru-RU')} ₽</span>
              <span class="t-caption">~${profile.dailyBudgetRub} ₽ в день</span>
            </div>
          </div>

          <hr class="divider">
          <div class="row-between">
            <span class="t-subhead">Белок для сытости</span>
            <span class="t-body t-num">~${targets.proteinG} г в день</span>
          </div>
          <p class="t-caption">Расчётный ориентир энергии ~${targets.kcalTarget} ккал зашит в конструктор тарелки автоматически.</p>
        </div>
      `;
    } else if (step === 8) {
      const showIosGuide = isIosNonStandalone();
      bodyHtml = `
        <div class="stack-2">
          <h1 class="t-large-title">${showIosGuide ? 'Поставь на экран «Домой»' : 'Всё готово к старту'}</h1>
          <p class="t-subhead">${
            showIosGuide
              ? 'Так «Курс» откроется на весь экран как обычное приложение и будет работать без интернета.'
              : 'Приложение сохраняет всё локально и работает без интернета.'
          }</p>
        </div>

        ${
          showIosGuide
            ? `
          <div class="list-group">
            <div class="list-row">
              <span class="step-index">1</span>
              <div class="stack-2" style="flex:1">
                <span class="t-body">Нажми кнопку «Поделиться» в нижней панели Safari</span>
              </div>
              <span class="list-row-icon">${icon('share', { size: 20 })}</span>
            </div>
            <div class="list-row">
              <span class="step-index">2</span>
              <div class="stack-2" style="flex:1">
                <span class="t-body">Выбери пункт «На экран «Домой»»</span>
              </div>
              <span class="list-row-icon">${icon('plus', { size: 20 })}</span>
            </div>
          </div>
        `
            : `
          <div class="card stack-3">
            <p class="t-body">Утром отметь время подъёма — лента сама пересчитает завтрак, выход, обед, ужин и отбой.</p>
            <p class="t-caption">Если откроешь сайт в Safari на iPhone, через «Поделиться → На экран Домой» он установится как отдельное приложение.</p>
          </div>
        `
        }
      `;
    }

    const entering = step !== lastRenderedStep && lastRenderedStep !== 0;
    lastRenderedStep = step;

    container.innerHTML = `
      <section class="onboarding screen-view ${entering ? 'is-entering' : ''}" aria-label="Настройка профиля">
        <div class="onboarding-top">
          ${
            step > 1
              ? `<button type="button" class="icon-btn" id="ob-back" aria-label="Назад">${icon('chevronLeft', { size: 22 })}</button>`
              : `<div style="width:44px"></div>`
          }
          <div class="onboarding-progress" style="--ob-steps:${totalSteps}" aria-label="Шаг ${step} из ${totalSteps}">${bars}</div>
          <div style="width:44px"></div>
        </div>

        <div class="onboarding-content">
          ${bodyHtml}
        </div>

        <div class="onboarding-footer">
          <button type="button" class="btn btn-primary btn-block" id="ob-next">
            ${step === totalSteps ? 'Начать курс' : 'Дальше'}
          </button>
          ${secondaryActionHtml}
        </div>
      </section>
    `;

    bindEvents();
  }

  function syncInputs() {
    const val = (sel) => container.querySelector(sel)?.value;
    if (val('#ob-age') !== undefined) draft.age = val('#ob-age');
    if (val('#ob-height') !== undefined) draft.heightCm = val('#ob-height');
    if (val('#ob-weight') !== undefined) draft.startWeightKg = val('#ob-weight');
    if (val('#ob-goal') !== undefined) draft.goalWeightKg = val('#ob-goal');
    if (val('#ob-steps') !== undefined) draft.baselineSteps = val('#ob-steps');
    if (val('#ob-budget') !== undefined) draft.dailyBudgetRub = val('#ob-budget');
    if (val('#ob-bed') !== undefined) draft.bedTime = val('#ob-bed');
    if (val('#ob-wake') !== undefined) draft.wakeTime = val('#ob-wake');
    if (val('#ob-tbed') !== undefined) draft.targetBedTime = val('#ob-tbed');
    if (val('#ob-twake') !== undefined) draft.targetWakeTime = val('#ob-twake');
    if (val('#ob-commute') !== undefined) draft.commuteMin = val('#ob-commute');
    if (val('#ob-walkstop') !== undefined) draft.walkToStopMin = val('#ob-walkstop');
    if (val('#ob-canteen-closes') !== undefined) draft.canteenCloses = val('#ob-canteen-closes');
    if (val('#ob-canteen-max') !== undefined) draft.canteenPriceMax = val('#ob-canteen-max');
  }

  function bindEvents() {
    container.querySelectorAll('[data-sex]').forEach((btn) => {
      btn.addEventListener('click', () => {
        syncInputs();
        draft.sex = btn.dataset.sex;
        errors.sex = '';
        render();
      });
    });

    container.querySelectorAll('[data-goal-preset]').forEach((btn) => {
      btn.addEventListener('click', () => {
        draft.goalWeightKg = btn.dataset.goalPreset;
        errors.goalWeightKg = '';
        render();
      });
    });

    container.querySelectorAll('[data-college-store]').forEach((btn) => {
      btn.addEventListener('click', () => {
        syncInputs();
        const id = btn.dataset.collegeStore;
        const set = new Set(draft.collegeStores);
        if (set.has(id)) set.delete(id);
        else set.add(id);
        draft.collegeStores = [...set];
        render();
      });
    });

    container.querySelectorAll('[data-home-store]').forEach((btn) => {
      btn.addEventListener('click', () => {
        syncInputs();
        const id = btn.dataset.homeStore;
        const set = new Set(draft.homeStores);
        if (set.has(id)) set.delete(id);
        else set.add(id);
        draft.homeStores = [...set];
        render();
      });
    });

    const canteenSwitch = container.querySelector('#ob-canteen-switch');
    if (canteenSwitch) {
      canteenSwitch.addEventListener('click', () => {
        syncInputs();
        draft.canteenEnabled = !draft.canteenEnabled;
        render();
      });
    }

    container.querySelectorAll('[data-ob-day][data-ob-type]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const idx = Number(btn.dataset.obDay);
        const type = btn.dataset.obType;
        draft.weekSchedule[idx].type = draft.weekSchedule[idx].type === type ? 'unknown' : type;
        render();
      });
    });

    container.querySelectorAll('[data-ob-time]').forEach((input) => {
      input.addEventListener('change', () => {
        const idx = Number(input.dataset.obDay);
        const field = input.dataset.obTime;
        draft.weekSchedule[idx][field] = input.value;
      });
    });

    const skipSched = container.querySelector('#ob-skip-sched');
    if (skipSched) {
      skipSched.addEventListener('click', () => {
        step += 1;
        render();
      });
    }

    const backBtn = container.querySelector('#ob-back');
    if (backBtn) {
      backBtn.addEventListener('click', () => {
        syncInputs();
        errors = {};
        step = Math.max(1, step - 1);
        render();
      });
    }

    const nextBtn = container.querySelector('#ob-next');
    if (nextBtn) {
      nextBtn.addEventListener('click', () => {
        syncInputs();
        if ((step <= 3 || step === 5) && !validateStep(step)) {
          render();
          return;
        }
        if (step < totalSteps) {
          step += 1;
          render();
        } else {
          commitAll();
        }
      });
    }
  }

  render();
}
