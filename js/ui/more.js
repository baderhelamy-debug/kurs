import {
  getProfile,
  saveProfile,
  getSettings,
  saveSettings,
  exportData,
  importData,
  resetAll,
  todayISO,
} from '../core/store.js';
import { icsDataUrl } from '../core/reminders.js';
import { icon } from './icons.js';
import { showToast, escapeHtml } from './toast.js';

const REMINDER_LABELS = [
  { key: 'weigh', label: 'Утреннее взвешивание' },
  { key: 'breakfast', label: 'Завтрак' },
  { key: 'lunch', label: 'Обед' },
  { key: 'walk', label: 'Прогулка' },
  { key: 'evening', label: 'Вечерняя пауза' },
];

let confirmReset = false;

export function renderMore(container) {
  const profile = getProfile();
  if (!profile) return;

  const settings = getSettings();

  container.innerHTML = `
    <div class="screen-view stack-6">
      <header class="page-header">
        <div class="page-header-inner">
          <div>
            <p class="page-date">Настройки и данные</p>
            <h1 class="t-large-title">Ещё</h1>
          </div>
        </div>
      </header>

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

      <section class="stack-2" aria-label="Напоминания">
        <h2 class="section-label" style="margin:0">Напоминания через Календарь</h2>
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
            <span>Добавить в Календарь (.ics)</span>
          </button>
          <p class="t-caption">На iPhone откроется файл календаря — нажми «Добавить все». Если удобнее без календаря, можно поставить тихий повтор в «Будильниках» или автоматизацию «Открыть URL» в приложении «Команды».</p>
        </div>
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
            <p class="t-subhead" style="color:var(--danger)">Удалить профиль, историю веса, шаги и продукты без возврата?</p>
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
            <li>постоянная тревога вокруг еды, желание вызывать рвоту или жесткие срывы</li>
            <li>болезненные ощущения в животе, отёки, перебои в сердце или одышка</li>
            <li>хронические заболевания (диабет, болезни ЖКТ, щитовидной железы) или возраст до 18 лет при выраженном лишнем весе</li>
          </ul>
        </div>
      </section>
    </div>
  `;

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
    a.download = `kurs-backup-${todayISO()}.json`;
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

  const resetAskBtn = container.querySelector('#btn-reset-ask');
  if (resetAskBtn) {
    resetAskBtn.addEventListener('click', () => {
      confirmReset = true;
      renderMore(container);
    });
  }

  const resetCancelBtn = container.querySelector('#btn-reset-cancel');
  if (resetCancelBtn) {
    resetCancelBtn.addEventListener('click', () => {
      confirmReset = false;
      renderMore(container);
    });
  }

  const resetConfirmBtn = container.querySelector('#btn-reset-confirm');
  if (resetConfirmBtn) {
    resetConfirmBtn.addEventListener('click', () => {
      confirmReset = false;
      resetAll();
      showToast('Данные сброшены');
    });
  }
}
