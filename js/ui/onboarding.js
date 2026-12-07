import { saveProfile, addWeight, todayISO } from '../core/store.js';
import { calcTargets, stepGoal } from '../core/engine.js';
import { icon } from './icons.js';
import { escapeHtml } from './toast.js';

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
  const totalSteps = 5;

  const draft = {
    sex: '',
    age: '',
    heightCm: '',
    startWeightKg: '',
    goalWeightKg: '',
    baselineSteps: '',
    dailyBudgetRub: '',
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
      createdAt: todayISO(),
    };
  }

  function commitProfile() {
    const profile = buildProfileObject();
    saveProfile(profile);
    addWeight(todayISO(), profile.startWeightKg);
    if (onComplete) onComplete();
  }

  function render() {
    const bars = Array.from({ length: totalSteps }, (_, idx) => {
      const active = idx < step ? 'is-active' : '';
      return `<div class="onboarding-step-bar ${active}"></div>`;
    }).join('');

    let bodyHtml = '';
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
            <span class="field-hint">Покажем готовые наборы из Пятёрочки, Магнита и варианты из дома</span>
            ${errors.dailyBudgetRub ? `<span class="field-error">${escapeHtml(errors.dailyBudgetRub)}</span>` : ''}
          </div>
        </div>
      `;
    } else if (step === 4) {
      const profile = buildProfileObject();
      const targets = calcTargets(profile);
      const sg = stepGoal(profile, [], todayISO());
      const lossDelta = (profile.startWeightKg - profile.goalWeightKg).toFixed(1);

      bodyHtml = `
        <div class="stack-2">
          <h1 class="t-large-title">Спокойный план готов</h1>
          <p class="t-subhead">Считать калории вручную не нужно — ориентируемся на размер тарелки, белок и шаги.</p>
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
              <span class="t-caption">Обед</span>
              <span class="summary-stat-val">до ${profile.dailyBudgetRub} ₽</span>
              <span class="t-caption">ориентир на день</span>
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
    } else if (step === 5) {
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
            <p class="t-body">Можно отметить приёмы пищи, собрать тарелку из того, что есть дома, или нажать «Хочу есть», если накрывает вечером.</p>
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
          <div class="onboarding-progress" aria-label="Шаг ${step} из ${totalSteps}">${bars}</div>
          <div style="width:44px"></div>
        </div>

        <div class="onboarding-content">
          ${bodyHtml}
        </div>

        <div class="onboarding-footer">
          <button type="button" class="btn btn-primary btn-block" id="ob-next">
            ${step === totalSteps ? 'Начать курс' : 'Дальше'}
          </button>
        </div>
      </section>
    `;

    bindEvents();
  }

  function syncInputs() {
    const ageEl = container.querySelector('#ob-age');
    const heightEl = container.querySelector('#ob-height');
    const weightEl = container.querySelector('#ob-weight');
    const goalEl = container.querySelector('#ob-goal');
    const stepsEl = container.querySelector('#ob-steps');
    const budgetEl = container.querySelector('#ob-budget');

    if (ageEl) draft.age = ageEl.value;
    if (heightEl) draft.heightCm = heightEl.value;
    if (weightEl) draft.startWeightKg = weightEl.value;
    if (goalEl) draft.goalWeightKg = goalEl.value;
    if (stepsEl) draft.baselineSteps = stepsEl.value;
    if (budgetEl) draft.dailyBudgetRub = budgetEl.value;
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
        if (step <= 3 && !validateStep(step)) {
          render();
          return;
        }
        if (step < totalSteps) {
          step += 1;
          render();
        } else {
          commitProfile();
        }
      });
    }
  }

  render();
}
