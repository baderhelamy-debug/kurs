import {
  getProfile,
  getWeights,
  getSteps,
  setSteps,
  getDayLog,
  updateDayLog,
  getAllDayLogs,
  todayISO,
  addWeight,
} from '../core/store.js';
import {
  calcTargets,
  mealBudgets,
  stepGoal,
  streak,
  dailyTip,
} from '../core/engine.js';
import { icon } from './icons.js';
import { navigate } from './router.js';
import { openCravingSheet } from './cravingSheet.js';
import { showToast, escapeHtml } from './toast.js';

function greetingForHour(hour) {
  if (hour >= 5 && hour < 12) return 'Доброе утро';
  if (hour >= 12 && hour < 18) return 'Добрый день';
  if (hour >= 18 && hour < 23) return 'Добрый вечер';
  return 'Спокойной ночи';
}

function formatRussianDate(iso) {
  const [y, m, d] = iso.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  const str = new Intl.DateTimeFormat('ru-RU', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  }).format(dt);
  return str.charAt(0).toUpperCase() + str.slice(1);
}

function daysBetweenISO(olderISO, newerISO) {
  const [y1, m1, d1] = olderISO.split('-').map(Number);
  const [y2, m2, d2] = newerISO.split('-').map(Number);
  const a = Date.UTC(y1, m1 - 1, d1);
  const b = Date.UTC(y2, m2 - 1, d2);
  return Math.round((b - a) / 86400000);
}

function pluralDays(n) {
  const mod10 = n % 10;
  const mod100 = n % 100;
  if (mod10 === 1 && mod100 !== 11) return 'день';
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return 'дня';
  return 'дней';
}

export function renderToday(container) {
  const profile = getProfile();
  if (!profile) return;

  const today = todayISO();
  const now = new Date();
  const hour = now.getHours();
  const isEvening = hour >= 18 || hour < 4;

  const weights = getWeights();
  const stepsArr = getSteps();
  const todayStepsRec = stepsArr.find((s) => s.date === today);
  const currentSteps = todayStepsRec ? todayStepsRec.steps : 0;

  const sg = stepGoal(profile, stepsArr, today);
  const dayLog = getDayLog(today);
  const allLogs = getAllDayLogs();
  const streakInfo = streak(allLogs, today);

  const latestWeight = weights.length ? weights[weights.length - 1] : null;
  const daysSinceWeigh = latestWeight ? daysBetweenISO(latestWeight.date, today) : 999;
  const showQuickWeigh = !latestWeight || daysSinceWeigh >= 3;

  const currentProfile = {
    ...profile,
    currentWeightKg: latestWeight ? latestWeight.kg : profile.startWeightKg,
  };
  const targets = calcTargets(currentProfile);
  const budgets = mealBudgets(targets.kcalTarget);

  const usedMealsKcal =
    (dayLog.breakfast ? budgets.breakfast : 0) +
    (dayLog.lunch ? budgets.lunch : 0) +
    (dayLog.dinner ? budgets.dinner : 0);
  const kcalLeft = Math.max(150, targets.kcalTarget - usedMealsKcal);

  const ringRadius = 46;
  const ringCirc = 2 * Math.PI * ringRadius;
  const stepProgress = sg.goal > 0 ? Math.min(1, currentSteps / sg.goal) : 0;
  const ringOffset = ringCirc * (1 - stepProgress);

  const tip = dailyTip(today);

  const meals = [
    { key: 'breakfast', label: 'Завтрак', hint: 'Дома · лёгкий старт', route: 'food', params: { tab: 'home', meal: 'breakfast' } },
    { key: 'lunch', label: 'Обед', hint: `Дома или наборы до ${profile.dailyBudgetRub} ₽`, route: 'food', params: { tab: 'lunch', meal: 'lunch' } },
    { key: 'dinner', label: 'Ужин', hint: 'Дома · ½ овощи и белок', route: 'food', params: { tab: 'home', meal: 'dinner' } },
  ];

  container.innerHTML = `
    <div class="screen-view stack-5">
      <header class="page-header">
        <div class="page-header-inner">
          <div>
            <p class="page-date">${escapeHtml(formatRussianDate(today))}</p>
            <h1 class="t-large-title">${greetingForHour(hour)}</h1>
          </div>
          <div class="t-caption t-num" style="text-align:right">
            Серия · ${streakInfo.current} ${pluralDays(streakInfo.current)}
          </div>
        </div>
      </header>

      <button type="button" class="craving-cta ${isEvening ? 'is-evening' : ''}" id="btn-craving">
        <div class="stack-2" style="gap:2px">
          ${isEvening ? `<span class="craving-cta-badge">Вечерняя поддержка</span>` : ''}
          <span class="t-section">Хочу есть</span>
          <span class="t-caption">10-минутная пауза и спокойные перекусы</span>
        </div>
        <span class="list-row-icon">${icon('pause', { size: 22 })}</span>
      </button>

      <section class="card stack-4" aria-label="Движение за сегодня">
        <div class="today-hero">
          <div class="step-ring-wrap">
            <svg class="step-ring-svg" viewBox="0 0 112 112" aria-hidden="true">
              <circle class="step-ring-track" cx="56" cy="56" r="${ringRadius}"></circle>
              <circle class="step-ring-fill" cx="56" cy="56" r="${ringRadius}" stroke-dasharray="${ringCirc.toFixed(2)}" stroke-dashoffset="${ringOffset.toFixed(2)}"></circle>
            </svg>
            <div class="step-ring-center">
              <span class="step-ring-value">${currentSteps.toLocaleString('ru-RU')}</span>
              <span class="step-ring-unit">шагов</span>
            </div>
          </div>

          <div class="stack-2">
            <h2 class="t-section">Шаги сегодня</h2>
            <p class="t-subhead t-num">Цель: ${sg.goal.toLocaleString('ru-RU')} шагов</p>
            ${
              sg.isWeekend
                ? `<p class="t-caption t-num">Выходной минимум — ${sg.weekendMin.toLocaleString('ru-RU')}</p>`
                : `<p class="t-caption">Возьми цифру из приложения «Здоровье»</p>`
            }
          </div>
        </div>

        <form class="step-quick-form" id="steps-form">
          <label class="sr-only" for="today-steps-input">Шаги за сегодня</label>
          <input
            id="today-steps-input"
            class="input input-recessed"
            type="text"
            inputmode="numeric"
            placeholder="Например, 5200"
            value="${currentSteps > 0 ? currentSteps : ''}"
          >
          <button type="button" class="btn btn-secondary btn-sm t-num" id="btn-steps-plus">+1 000</button>
          <button type="submit" class="btn btn-primary btn-sm">Записать</button>
        </form>
      </section>

      ${
        showQuickWeigh
          ? `
        <section class="card stack-3" aria-label="Быстрый ввод веса">
          <div class="row-between">
            <div>
              <h2 class="t-section">Взвешивание</h2>
              <p class="t-caption">${
                latestWeight
                  ? `Последний вес был ${daysSinceWeigh} ${pluralDays(daysSinceWeigh)} назад (${latestWeight.kg} кг)`
                  : 'Запиши первый контрольный вес'
              }</p>
            </div>
            <span class="list-row-icon">${icon('scale', { size: 20 })}</span>
          </div>
          <form class="step-quick-form" id="quick-weigh-form" style="margin-top:0">
            <label class="sr-only" for="quick-weigh-input">Вес в килограммах</label>
            <div class="input-wrap" style="flex:1">
              <input
                id="quick-weigh-input"
                class="input input-recessed has-unit"
                type="text"
                inputmode="decimal"
                placeholder="${latestWeight ? latestWeight.kg : profile.startWeightKg}"
              >
              <span class="input-unit">кг</span>
            </div>
            <button type="submit" class="btn btn-primary btn-sm">Сохранить</button>
          </form>
        </section>
      `
          : ''
      }

      <section class="stack-2" aria-label="План питания">
        <div class="row-between">
          <h2 class="section-label" style="margin:0">План дня</h2>
          <a href="#/food" class="t-caption" style="text-decoration:none;font-weight:500;padding-right:4px">Конструктор тарелки</a>
        </div>
        <div class="list-group">
          ${meals
            .map(
              (m) => `
            <div class="meal-row">
              <button type="button" class="meal-check-btn" data-meal-toggle="${m.key}" aria-pressed="${Boolean(dayLog[m.key])}">
                <span class="check-circle">${icon('check', { size: 14, strokeWidth: 2.2 })}</span>
                <span class="stack-2" style="gap:2px">
                  <span class="t-body meal-title" style="font-weight:500">${m.label}</span>
                  <span class="t-caption">${m.hint}</span>
                </span>
              </button>
              <button type="button" class="icon-btn" data-meal-open="${m.key}" aria-label="Открыть идеи для приёма пищи: ${m.label}">
                ${icon('chevronRight', { size: 18 })}
              </button>
            </div>
          `
            )
            .join('')}
        </div>
      </section>

      <section class="card streak-card" aria-label="Итог дня и серия">
        <div class="stack-2" style="gap:4px">
          <div class="row" style="gap:8px">
            <span class="streak-num">${streakInfo.current}</span>
            <span class="t-subhead">${pluralDays(streakInfo.current)} подряд · лучшая ${streakInfo.best}</span>
          </div>
          <p class="t-caption">Один пропуск серию не рвёт — главное не пропускать два дня подряд</p>
        </div>
        <button
          type="button"
          class="btn ${dayLog.checkIn ? 'btn-secondary' : 'btn-primary'} btn-sm"
          id="btn-checkin"
          aria-pressed="${dayLog.checkIn}"
        >
          ${dayLog.checkIn ? 'Засчитан' : 'День засчитан'}
        </button>
      </section>

      <section class="card-recessed stack-2" aria-label="Совет дня">
        <div class="row" style="gap:8px">
          <span class="list-row-icon">${icon('info', { size: 18 })}</span>
          <span class="t-caption" style="font-weight:500;color:var(--text-secondary)">На заметку</span>
        </div>
        <p class="t-subhead" style="color:var(--text-primary)">${escapeHtml(tip)}</p>
      </section>
    </div>
  `;

  container.querySelector('#btn-craving').addEventListener('click', () => {
    openCravingSheet({ kcalLeft });
  });

  const stepsInput = container.querySelector('#today-steps-input');
  container.querySelector('#btn-steps-plus').addEventListener('click', () => {
    const cur = Number(String(stepsInput.value).replace(/\s/g, '')) || currentSteps;
    const next = Math.min(99999, cur + 1000);
    setSteps(today, next);
    showToast(`Записано ${next.toLocaleString('ru-RU')} шагов`);
  });

  container.querySelector('#steps-form').addEventListener('submit', (e) => {
    e.preventDefault();
    const raw = Number(String(stepsInput.value).replace(/\s/g, ''));
    if (!Number.isFinite(raw) || raw < 0 || raw > 100000) {
      showToast('Укажи число шагов от 0 до 100 000', { type: 'error' });
      return;
    }
    setSteps(today, Math.round(raw));
    showToast('Шаги сохранены');
  });

  const weighForm = container.querySelector('#quick-weigh-form');
  if (weighForm) {
    weighForm.addEventListener('submit', (e) => {
      e.preventDefault();
      const raw = Number(String(container.querySelector('#quick-weigh-input').value).replace(',', '.').trim());
      if (!Number.isFinite(raw) || raw < 35 || raw > 250) {
        showToast('Укажи вес от 35 до 250 кг', { type: 'error' });
        return;
      }
      addWeight(today, Number(raw.toFixed(1)));
      showToast('Вес записан');
    });
  }

  container.querySelectorAll('[data-meal-toggle]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const key = btn.dataset.mealToggle;
      updateDayLog(today, { [key]: !dayLog[key] });
    });
  });

  container.querySelectorAll('[data-meal-open]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const key = btn.dataset.mealOpen;
      if (key === 'lunch') {
        navigate('food', { tab: 'lunch' });
      } else {
        navigate('food', { tab: 'home', meal: key });
      }
    });
  });

  container.querySelector('#btn-checkin').addEventListener('click', () => {
    const next = !dayLog.checkIn;
    updateDayLog(today, { checkIn: next });
    showToast(next ? 'День засчитан' : 'Отметка снята');
  });
}
