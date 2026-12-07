import {
  getProfile,
  getRoutine,
  getPlaces,
  getSchedule,
  setSchedule,
  getWeekSchedule,
  mondayOf,
  getSleepLog,
  setSleepLog,
  getSleepLogs,
  getSpends,
  addSpend,
  getWeights,
  getSteps,
  setSteps,
  getDayLog,
  updateDayLog,
  getAllDayLogs,
  getPantry,
  todayISO,
  addWeight,
} from '../core/store.js';
import {
  calcTargets,
  mealBudgets,
  stepGoal,
  streak,
  dailyTip,
  planDay,
  sleepPlan,
  weekBudget,
} from '../core/engine.js';
import { icon } from './icons.js';
import { navigate } from './router.js';
import { openCravingSheet } from './cravingSheet.js';
import { analyzeTimeline, renderFocusCardHtml, renderTimelineHtml, toExtMin } from './timeline.js';
import { showToast, escapeHtml } from './toast.js';

function addDaysISO(iso, delta) {
  const [y, m, d] = iso.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + delta));
  return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}-${String(dt.getUTCDate()).padStart(2, '0')}`;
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
  return Math.round((Date.UTC(y2, m2 - 1, d2) - Date.UTC(y1, m1 - 1, d1)) / 86400000);
}

function pluralDays(n) {
  const mod10 = n % 10;
  const mod100 = n % 100;
  if (mod10 === 1 && mod100 !== 11) return 'день';
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return 'дня';
  return 'дней';
}

function smartGreeting(now, timelineState, tomorrowSchedule, boundaryHour) {
  const h = now.getHours();
  const isLateNight = h < boundaryHour || h >= 23 || timelineState.afterKitchenClosed;

  if (isLateNight) {
    if (tomorrowSchedule?.type === 'college' && tomorrowSchedule.start) {
      return {
        title: 'Поздно',
        sub: `Завтра в ${tomorrowSchedule.start} пары — пора закругляться`,
      };
    }
    return {
      title: 'Поздно',
      sub: 'День почти закрыт — спокойной подготовки ко сну',
    };
  }
  if (h >= boundaryHour && h < 12) return { title: 'Доброе утро', sub: '' };
  if (h >= 12 && h < 18) return { title: 'Добрый день', sub: '' };
  return { title: 'Добрый вечер', sub: '' };
}

let showSpendForm = false;
let quickSchedMode = false;

export function renderToday(container) {
  const profile = getProfile();
  if (!profile) return;

  const now = new Date();
  const routine = getRoutine();
  const places = getPlaces();
  const boundaryHour = routine.dayBoundaryHour ?? 5;
  const today = todayISO(now);
  const tomorrow = addDaysISO(today, 1);

  const todaySchedule = getSchedule(today);
  const tomorrowSchedule = getSchedule(tomorrow);
  const thisMonday = mondayOf(today);
  const weekSchedule = getWeekSchedule(thisMonday);
  const nextWeekSchedule = getWeekSchedule(addDaysISO(thisMonday, 7));

  const sleepLog = getSleepLog(today);
  const allSleepLogs = getSleepLogs();
  const sp = sleepPlan(routine, allSleepLogs, tomorrowSchedule, today);

  const pantryIds = getPantry();
  const nowMin = now.getHours() * 60 + now.getMinutes();

  const plan = planDay({
    dateISO: today,
    profile,
    routine,
    places,
    schedule: todaySchedule,
    tomorrowSchedule,
    sleepLog,
    sleepLogs: allSleepLogs,
    pantryIds,
    nowMin,
  });

  const dayLog = getDayLog(today);
  const timelineState = analyzeTimeline(plan, dayLog, now, boundaryHour);
  const greeting = smartGreeting(now, timelineState, tomorrowSchedule, boundaryHour);

  const weights = getWeights();
  const stepsArr = getSteps();
  const todayStepsRec = stepsArr.find((s) => s.date === today);
  const currentSteps = todayStepsRec ? todayStepsRec.steps : 0;
  const sg = stepGoal(profile, stepsArr, today);
  const allLogs = getAllDayLogs();
  const streakInfo = streak(allLogs, today);

  const latestWeight = weights.length ? weights[weights.length - 1] : null;
  const daysSinceWeigh = latestWeight ? daysBetweenISO(latestWeight.date, today) : 999;
  const showQuickWeigh = !latestWeight || daysSinceWeigh >= 3;

  const targets = calcTargets({
    ...profile,
    currentWeightKg: latestWeight ? latestWeight.kg : profile.startWeightKg,
  });
  const budgets = mealBudgets(targets.kcalTarget);
  const usedMealsKcal =
    (dayLog.breakfast ? budgets.breakfast : 0) +
    (dayLog.lunch ? budgets.lunch : 0) +
    (dayLog.dinner ? budgets.dinner : 0);
  const kcalLeft = Math.max(150, targets.kcalTarget - usedMealsKcal);

  const spends = getSpends(thisMonday);
  const weeklyRub = (profile.dailyBudgetRub || 300) * 7;
  const wallet = weekBudget(spends, weeklyRub, today, weekSchedule);
  const walletPct = weeklyRub > 0 ? Math.min(100, Math.round((wallet.spent / weeklyRub) * 100)) : 0;

  const isSundayEvening = now.getDay() === 0 && (now.getHours() >= 17 || timelineState.afterDinner);
  const weekAllUnknown = weekSchedule.every((d) => d.type === 'unknown');
  const nextWeekEmpty = nextWeekSchedule.every((d) => d.type === 'unknown');
  const showWeekPrompt = weekAllUnknown || (isSundayEvening && nextWeekEmpty);

  const showSleepCard =
    timelineState.afterDinner ||
    timelineState.nearSleep ||
    timelineState.afterKitchenClosed ||
    now.getHours() < boundaryHour;

  const cravingProminent = timelineState.afterDinner || timelineState.afterKitchenClosed;
  const commuteSteps = (routine.walkToStopMin || 7) * 2 * 100;

  const tonightExt = toExtMin(sp.tonightTarget, 0, boundaryHour);
  const minBedExt = toExtMin(sp.minBedBy, 0, boundaryHour);
  const showMinDeadline = minBedExt <= tonightExt + 60;
  const sleepThirdLabel = showMinDeadline ? 'Минимум' : 'Цель режима';
  const sleepThirdVal = showMinDeadline ? sp.minBedBy : routine.targetBedTime || '00:00';

  const ringRadius = 46;
  const ringCirc = 2 * Math.PI * ringRadius;
  const stepProgress = sg.goal > 0 ? Math.min(1, currentSteps / sg.goal) : 0;
  const ringOffset = ringCirc * (1 - stepProgress);
  const tip = dailyTip(today);

  container.innerHTML = `
    <div class="screen-view stack-5">
      <header class="page-header">
        <div class="page-header-inner">
          <div>
            <p class="page-date">${escapeHtml(formatRussianDate(today))}</p>
            <h1 class="t-large-title">${escapeHtml(greeting.title)}</h1>
            ${greeting.sub ? `<p class="t-caption" style="margin-top:2px;color:var(--text-secondary)">${escapeHtml(greeting.sub)}</p>` : ''}
          </div>
          <div class="stack-2" style="align-items:flex-end;gap:4px">
            <span class="t-caption t-num">Серия · ${streakInfo.current} ${pluralDays(streakInfo.current)}</span>
            ${
              !cravingProminent
                ? `<button type="button" class="craving-compact" id="btn-craving-compact">${icon('pause', { size: 16 })}<span>Хочу есть</span></button>`
                : ''
            }
          </div>
        </div>
      </header>

      ${
        !sleepLog
          ? `
        <section class="card stack-3" aria-label="Утренний чек-ин сна">
          <div class="row-between">
            <div>
              <h2 class="t-section">Во сколько лёг и встал</h2>
              <p class="t-caption">Перестроим ленту дня от твоего реального подъёма</p>
            </div>
            <span class="list-row-icon">${icon('moon', { size: 20 })}</span>
          </div>
          <form class="stack-3" id="sleep-checkin-form">
            <div class="time-pair-grid">
              <div class="field" style="gap:4px">
                <label class="t-caption" for="ci-bed">Лёг</label>
                <input id="ci-bed" type="time" class="input input-recessed" value="${escapeHtml(sp.avgBed || routine.bedTime || '01:00')}">
              </div>
              <div class="field" style="gap:4px">
                <label class="t-caption" for="ci-wake">Встал</label>
                <input id="ci-wake" type="time" class="input input-recessed" value="${escapeHtml(sp.avgWake || routine.wakeTime || '09:00')}">
              </div>
            </div>
            <button type="submit" class="btn btn-primary btn-block">Построить день</button>
          </form>
        </section>
      `
          : ''
      }

      ${
        todaySchedule.type === 'unknown'
          ? `
        <section class="card stack-3" aria-label="Расписание на сегодня">
          <div class="row-between">
            <div>
              <h2 class="t-section">Какие сегодня пары</h2>
              <p class="t-caption">Уточни — подберём выход, столовую и ужин</p>
            </div>
            <span class="list-row-icon">${icon('calendar', { size: 20 })}</span>
          </div>
          ${
            quickSchedMode
              ? `
            <form class="stack-3" id="quick-sched-form">
              <div class="time-pair-grid">
                <div class="field" style="gap:4px">
                  <label class="t-caption" for="qs-start">Начало</label>
                  <input id="qs-start" type="time" class="input input-recessed" value="08:30">
                </div>
                <div class="field" style="gap:4px">
                  <label class="t-caption" for="qs-end">Конец</label>
                  <input id="qs-end" type="time" class="input input-recessed" value="14:00">
                </div>
              </div>
              <div class="row">
                <button type="submit" class="btn btn-primary btn-sm" style="flex:1">Сохранить пары</button>
                <button type="button" class="btn btn-secondary btn-sm" id="qs-cancel">Отмена</button>
              </div>
            </form>
          `
              : `
            <div class="row">
              <button type="button" class="btn btn-primary btn-sm" style="flex:1" id="qs-has-classes">Есть пары</button>
              <button type="button" class="btn btn-secondary btn-sm" style="flex:1" id="qs-no-classes">Нет пар</button>
            </div>
          `
          }
        </section>
      `
          : ''
      }

      ${
        plan.warnings && plan.warnings.length > 0
          ? `
        <section class="card card-warning stack-2" aria-label="Предупреждения дня">
          ${plan.warnings
            .map(
              (w) => `
            <div class="row" style="align-items:flex-start;gap:10px">
              <span style="color:var(--warning);flex-shrink:0;padding-top:2px">${icon('alert', { size: 18 })}</span>
              <p class="t-subhead" style="color:var(--text-primary)">${escapeHtml(w)}</p>
            </div>
          `
            )
            .join('')}
        </section>
      `
          : ''
      }

      ${
        !(showSleepCard && timelineState.focusEvent?.type === 'sleep')
          ? renderFocusCardHtml(timelineState, { suppressCravingCta: cravingProminent })
          : ''
      }

      ${
        cravingProminent
          ? `
        <button type="button" class="craving-cta is-evening" id="btn-craving-main">
          <div class="stack-2" style="gap:2px">
            <span class="craving-cta-badge">${timelineState.afterKitchenClosed ? 'Ночной голод' : 'Вечерняя поддержка'}</span>
            <span class="t-section">Хочу есть</span>
            <span class="t-caption">${
              timelineState.afterKitchenClosed
                ? 'Тёплый чай, 10-минутная пауза и лёгкий перекус'
                : '10-минутная пауза и спокойные перекусы'
            }</span>
          </div>
          <span class="list-row-icon">${icon('pause', { size: 22 })}</span>
        </button>
      `
          : ''
      }

      ${
        showSleepCard
          ? `
        <section class="sleep-card" aria-label="План сна на эту ночь">
          <div class="row-between">
            <div class="row" style="gap:8px">
              <span class="list-row-icon">${icon('moon', { size: 20 })}</span>
              <h2 class="t-section">Сон сегодня</h2>
            </div>
            <span class="t-caption t-num">Средний · ${sp.avgSleepH} ч</span>
          </div>
          <div class="sleep-times-row">
            <div class="sleep-metric">
              <span class="t-caption">Подъём завтра</span>
              <span class="sleep-metric-val">${escapeHtml(sp.wakeTomorrow)}</span>
            </div>
            <div class="sleep-metric">
              <span class="t-caption">Ориентир</span>
              <span class="sleep-metric-val">${escapeHtml(sp.tonightTarget)}</span>
            </div>
            <div class="sleep-metric">
              <span class="t-caption">${sleepThirdLabel}</span>
              <span class="sleep-metric-val">${escapeHtml(sleepThirdVal)}</span>
            </div>
          </div>
          <p class="t-subhead">${escapeHtml(sp.message)}</p>
        </section>
      `
          : ''
      }

      ${renderTimelineHtml(timelineState)}

      ${
        showWeekPrompt
          ? `
        <button type="button" class="card list-row list-row-btn" id="btn-week-prompt" style="width:100%">
          <div class="stack-2" style="gap:2px">
            <span class="t-section">Вбей расписание недели</span>
            <span class="t-caption">Тогда план подъёма, обеда и столовой посчитается на все 7 дней вперёд</span>
          </div>
          <span class="list-row-icon">${icon('chevronRight', { size: 20 })}</span>
        </button>
      `
          : ''
      }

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
                : todaySchedule.type === 'college'
                  ? `<p class="t-caption t-num">Дорога до остановки даст ~${commuteSteps.toLocaleString('ru-RU')} шагов</p>`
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

      <section class="card stack-3" aria-label="Кошелёк недели">
        <div class="row-between">
          <div class="row" style="gap:8px">
            <span class="list-row-icon">${icon('wallet', { size: 20 })}</span>
            <h2 class="t-section">Кошелёк недели</h2>
          </div>
          <button type="button" class="btn btn-secondary btn-sm" id="btn-toggle-spend">
            ${showSpendForm ? 'Скрыть' : '+ потратил'}
          </button>
        </div>

        <div class="stack-2">
          <div class="row-between t-subhead t-num">
            <span>Потрачено ${wallet.spent.toLocaleString('ru-RU')} из ${weeklyRub.toLocaleString('ru-RU')} ₽</span>
            <span style="font-weight:500;color:${wallet.left < 0 ? 'var(--warning)' : 'var(--text-primary)'}">
              ${wallet.left >= 0 ? `Осталось ${wallet.left.toLocaleString('ru-RU')} ₽` : `Перерасход ${Math.abs(wallet.left).toLocaleString('ru-RU')} ₽`}
            </span>
          </div>
          <div class="wallet-bar-track" aria-hidden="true">
            <div class="wallet-bar-fill ${wallet.left < 0 ? 'is-over' : ''}" style="width:${walletPct}%"></div>
          </div>
          <p class="t-caption t-num">
            ${
              wallet.collegeDaysLeft > 0
                ? `≈${wallet.perDayLeft.toLocaleString('ru-RU')} ₽ на учебный день (осталось ${wallet.collegeDaysLeft})`
                : `≈${wallet.perDayLeft.toLocaleString('ru-RU')} ₽ в день до конца недели`
            }
          </p>
        </div>

        ${
          showSpendForm
            ? `
          <form class="stack-2" id="quick-spend-form">
            <div class="row" style="gap:8px">
              <div class="input-wrap" style="width:128px;flex-shrink:0">
                <input id="spend-rub" class="input input-recessed has-unit" type="text" inputmode="numeric" placeholder="210" aria-label="Сумма в рублях">
                <span class="input-unit">₽</span>
              </div>
              <input id="spend-where" class="input input-recessed" type="text" placeholder="Столовая / Пятёрочка" aria-label="Где потратил">
            </div>
            <button type="submit" class="btn btn-primary btn-sm btn-block">Записать трату</button>
          </form>
        `
            : ''
        }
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

  const openCraving = () =>
    openCravingSheet({
      kcalLeft,
      afterKitchenClosed: timelineState.afterKitchenClosed,
      wakeTomorrow: sp.wakeTomorrow,
    });

  container.querySelector('#btn-craving-compact')?.addEventListener('click', openCraving);
  container.querySelector('#btn-craving-main')?.addEventListener('click', openCraving);

  container.querySelector('#sleep-checkin-form')?.addEventListener('submit', (e) => {
    e.preventDefault();
    const bed = container.querySelector('#ci-bed').value;
    const wake = container.querySelector('#ci-wake').value;
    if (!bed || !wake) return;
    setSleepLog(today, { bed, wake });
    showToast('Лента дня перестроена под твой подъём');
  });

  container.querySelector('#qs-has-classes')?.addEventListener('click', () => {
    quickSchedMode = true;
    renderToday(container);
  });

  container.querySelector('#qs-cancel')?.addEventListener('click', () => {
    quickSchedMode = false;
    renderToday(container);
  });

  container.querySelector('#qs-no-classes')?.addEventListener('click', () => {
    quickSchedMode = false;
    setSchedule(today, { type: 'off' });
    showToast('Сегодня выходной — лента обновлена');
  });

  container.querySelector('#quick-sched-form')?.addEventListener('submit', (e) => {
    e.preventDefault();
    const start = container.querySelector('#qs-start').value || '08:30';
    const end = container.querySelector('#qs-end').value || '14:00';
    quickSchedMode = false;
    setSchedule(today, { type: 'college', start, end });
    showToast(`Пары ${start}–${end} сохранены`);
  });

  container.querySelector('#btn-open-schedule')?.addEventListener('click', () => {
    navigate('schedule');
  });
  container.querySelector('#btn-week-prompt')?.addEventListener('click', () => {
    navigate('schedule');
  });

  container.querySelectorAll('[data-tl-toggle]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const key = btn.dataset.tlToggle;
      updateDayLog(today, { [key]: !dayLog[key] });
    });
  });

  container.querySelectorAll('[data-tl-action]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const act = btn.dataset.tlAction;
      if (act === 'open-lunch') navigate('food', { tab: 'lunch' });
      else if (act === 'open-wayhome') navigate('food', { tab: 'lunch', section: 'wayhome' });
      else if (act === 'open-home-breakfast') navigate('food', { tab: 'home', meal: 'breakfast' });
      else if (act === 'open-home-lunch') navigate('food', { tab: 'home', meal: 'lunch' });
      else if (act === 'open-home-dinner') navigate('food', { tab: 'home', meal: 'dinner' });
      else if (act === 'open-craving') openCraving();
    });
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

  container.querySelector('#btn-toggle-spend').addEventListener('click', () => {
    showSpendForm = !showSpendForm;
    renderToday(container);
  });

  container.querySelector('#quick-spend-form')?.addEventListener('submit', (e) => {
    e.preventDefault();
    const rub = Number(String(container.querySelector('#spend-rub').value).replace(',', '.').trim());
    const where = container.querySelector('#spend-where').value.trim() || 'Еда';
    if (!Number.isFinite(rub) || rub <= 0 || rub > 50000) {
      showToast('Укажи сумму в рублях', { type: 'error' });
      return;
    }
    showSpendForm = false;
    addSpend(today, Math.round(rub), where);
    showToast(`Записано ${Math.round(rub)} ₽ (${where})`);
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

  container.querySelector('#btn-checkin').addEventListener('click', () => {
    const next = !dayLog.checkIn;
    updateDayLog(today, { checkIn: next });
    showToast(next ? 'День засчитан' : 'Отметка снята');
  });
}
