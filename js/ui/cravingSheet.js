import { getPantry, getDayLog, updateDayLog, todayISO } from '../core/store.js';
import { cravingPlan } from '../core/engine.js';
import { attachSheetGesture } from './spring.js';
import { icon } from './icons.js';
import { showToast, escapeHtml } from './toast.js';

let activeCleanup = null;

export function openCravingSheet({ kcalLeft = 250, afterKitchenClosed = false, wakeTomorrow = null } = {}) {
  const root = document.getElementById('sheet-root');
  if (!root) return;

  if (activeCleanup) {
    activeCleanup();
    activeCleanup = null;
  }

  const today = todayISO();
  const hour = new Date().getHours();
  const plan = cravingPlan(hour, getPantry(), kcalLeft, {
    afterKitchenClosed,
    wakeTomorrow,
  });

  const isNightMode = afterKitchenClosed || (hour >= 0 && hour < 5);
  const timerStep = (plan.steps || []).find((s) => s.timerSec && s.timerSec > 0);
  const totalSec = timerStep ? timerStep.timerSec : 600;
  let remaining = totalSec;
  let running = false;
  let intervalId = null;

  const headingTitle = isNightMode ? 'Ночной голод' : 'Пауза перед едой';
  const timerDesc = isNightMode
    ? wakeTomorrow
      ? `Кухня уже закрыта, завтра подъём в ${wakeTomorrow}. Дай телу 10 минут и выпей тёплой воды или чая.`
      : 'Кухня уже закрыта. Дай себе 10 минут — ночью часто просит энергии усталость.'
    : 'Импульс поесть часто стихает за 10 минут. Спокойно проверь, голод это или усталость.';

  root.innerHTML = `
    <div class="sheet-backdrop" id="craving-backdrop"></div>
    <div class="sheet-container">
      <div class="sheet-panel" id="craving-panel" role="dialog" aria-modal="true" aria-labelledby="craving-title">
        <div class="sheet-handle-area" id="craving-handle">
          <div class="sheet-grabber"></div>
        </div>
        <div class="sheet-header">
          <h2 class="t-title" id="craving-title">${escapeHtml(headingTitle)}</h2>
          <button type="button" class="icon-btn" id="craving-close" aria-label="Закрыть">${icon('close', { size: 20 })}</button>
        </div>
        <div class="sheet-body stack-5">
          <div class="card-recessed stack-3" style="text-align:center">
            <div class="timer-ring-wrap">
              <svg class="timer-ring-svg" viewBox="0 0 120 120" aria-hidden="true">
                <circle cx="60" cy="60" r="50" fill="none" stroke="var(--bg-surface)" stroke-width="8"></circle>
                <circle id="craving-ring-fill" cx="60" cy="60" r="50" fill="none" stroke="${isNightMode ? 'var(--warning)' : 'var(--accent)'}" stroke-width="8" stroke-linecap="round" stroke-dasharray="314.16" stroke-dashoffset="0"></circle>
              </svg>
              <span class="timer-ring-value" id="craving-timer-text">10:00</span>
            </div>
            <p class="t-subhead">${escapeHtml(timerDesc)}</p>
            <div class="row" style="justify-content:center">
              <button type="button" class="btn btn-primary btn-sm" id="craving-timer-toggle">Запустить паузу</button>
              <button type="button" class="btn btn-secondary btn-sm" id="craving-timer-reset">Сбросить</button>
            </div>
          </div>

          <div class="stack-2">
            <h3 class="section-label">Простой порядок действий</h3>
            <div class="stack-2">
              ${(plan.steps || [])
                .map(
                  (s, i) => `
                <div class="step-card">
                  <span class="step-index">${i + 1}</span>
                  <div class="stack-2" style="gap:2px">
                    <span class="t-body" style="font-weight:500">${escapeHtml(s.title)}</span>
                    <span class="t-subhead">${escapeHtml(s.text)}</span>
                  </div>
                </div>
              `
                )
                .join('')}
            </div>
          </div>

          <div class="stack-2">
            <h3 class="section-label">${isNightMode ? 'Лёгкий разрешённый перекус' : 'Если всё же хочется перекусить'}</h3>
            <div class="list-group">
              ${(plan.snackOptions || [])
                .map(
                  (opt) => `
                <div class="list-row">
                  <div class="stack-2" style="gap:2px">
                    <span class="t-body">${escapeHtml(opt.name)}</span>
                    <span class="t-caption">${escapeHtml(opt.portionText)}</span>
                  </div>
                  <span class="t-caption t-num" style="white-space:nowrap;flex-shrink:0">~${Math.round(opt.kcal || 0)} ккал</span>
                </div>
              `
                )
                .join('')}
            </div>
          </div>

          <button type="button" class="btn btn-primary btn-block" id="craving-done">
            ${icon('check', { size: 18 })}
            <span>Пауза помогла</span>
          </button>
        </div>
      </div>
    </div>
  `;

  const backdrop = root.querySelector('#craving-backdrop');
  const panel = root.querySelector('#craving-panel');
  const handle = root.querySelector('#craving-handle');
  const closeBtn = root.querySelector('#craving-close');
  const timerText = root.querySelector('#craving-timer-text');
  const ringFill = root.querySelector('#craving-ring-fill');
  const toggleBtn = root.querySelector('#craving-timer-toggle');
  const resetBtn = root.querySelector('#craving-timer-reset');
  const doneBtn = root.querySelector('#craving-done');

  const CIRC = 2 * Math.PI * 50;

  function renderTimer() {
    const mins = Math.floor(remaining / 60);
    const secs = remaining % 60;
    timerText.textContent = `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
    const progress = 1 - remaining / totalSec;
    ringFill.style.strokeDashoffset = (CIRC * progress).toFixed(2);
    toggleBtn.textContent = running ? 'Пауза' : remaining < totalSec ? 'Продолжить' : 'Запустить паузу';
  }

  function stopTimer() {
    running = false;
    if (intervalId) {
      clearInterval(intervalId);
      intervalId = null;
    }
  }

  const gesture = attachSheetGesture({
    sheetEl: panel,
    handleEl: handle,
    backdropEl: backdrop,
    onDismiss: () => {
      cleanup();
    },
  });

  function completeAndClose() {
    stopTimer();
    const log = getDayLog(today);
    updateDayLog(today, { cravingsHandled: (log.cravingsHandled || 0) + 1 });
    showToast('Отмечено в сегодняшнем дне');
    gesture.close();
  }

  function cleanup() {
    stopTimer();
    document.removeEventListener('keydown', onKeyDown);
    gesture.destroy();
    root.innerHTML = '';
    activeCleanup = null;
  }

  function onKeyDown(e) {
    if (e.key === 'Escape') {
      gesture.close();
    }
  }

  activeCleanup = cleanup;
  document.addEventListener('keydown', onKeyDown);

  closeBtn.addEventListener('click', () => gesture.close());
  backdrop.addEventListener('click', () => gesture.close());

  toggleBtn.addEventListener('click', () => {
    if (running) {
      stopTimer();
      renderTimer();
      return;
    }
    if (remaining <= 0) remaining = totalSec;
    running = true;
    renderTimer();
    intervalId = setInterval(() => {
      remaining = Math.max(0, remaining - 1);
      renderTimer();
      if (remaining === 0) {
        completeAndClose();
      }
    }, 1000);
  });

  resetBtn.addEventListener('click', () => {
    stopTimer();
    remaining = totalSec;
    renderTimer();
  });

  doneBtn.addEventListener('click', () => {
    completeAndClose();
  });

  renderTimer();
  gesture.open();
  closeBtn.focus();
}
