import {
  getProfile,
  getWeights,
  getPantry,
  setPantry,
  todayISO,
} from '../core/store.js';
import {
  calcTargets,
  mealBudgets,
  buildPlate,
  suggestLunches,
} from '../core/engine.js';
import { FOODS } from '../data/foods.js';
import { icon } from './icons.js';
import { escapeHtml } from './toast.js';

const CATEGORY_GROUPS = [
  { id: 'ready', label: 'Готовые блюда и супы', categories: ['ready'] },
  { id: 'protein', label: 'Белок и молочное', categories: ['protein', 'dairy'] },
  { id: 'veg', label: 'Овощи и фрукты', categories: ['veg', 'fruit'] },
  { id: 'carb', label: 'Гарниры и хлеб', categories: ['carb', 'bread'] },
  { id: 'sauce', label: 'Соусы и сладкое', categories: ['sauce', 'sweet'] },
];

let uiState = {
  tab: 'home', // 'home' | 'lunch'
  meal: null, // 'breakfast' | 'lunch' | 'dinner'
  budgetRub: null,
  noMicrowave: false,
};

function defaultMealForHour() {
  const h = new Date().getHours();
  if (h < 12) return 'breakfast';
  if (h < 17) return 'lunch';
  return 'dinner';
}

function plateDiagramSvg(items, foodsById) {
  let hasVeg = false;
  let hasProtein = false;
  let hasCarb = false;
  let hasReady = false;

  for (const item of items) {
    const f = foodsById[item.foodId];
    if (!f) continue;
    if (f.category === 'veg' || f.category === 'fruit') hasVeg = true;
    else if (f.category === 'protein' || f.category === 'dairy') hasProtein = true;
    else if (f.category === 'carb' || f.category === 'bread') hasCarb = true;
    else if (f.category === 'ready') hasReady = true;
  }

  const vegColor = hasVeg ? 'var(--plate-veg)' : 'var(--bg-recessed)';
  const proteinColor = hasProtein || hasReady ? 'var(--plate-protein)' : 'var(--bg-recessed)';
  const carbColor = hasCarb || hasReady ? 'var(--plate-carb)' : 'var(--bg-recessed)';

  // Clean 88x88 ceramic plate diagram: Left half = veg, top-right = protein, bottom-right = carb
  return `
    <svg class="plate-diagram" viewBox="0 0 88 88" aria-hidden="true">
      <circle cx="44" cy="44" r="42" fill="var(--bg-recessed)" stroke="var(--border-hairline)" stroke-width="1"/>
      <!-- Left half: Vegetables (½) -->
      <path d="M 42 8 A 36 36 0 0 0 42 80 Z" fill="${vegColor}" opacity="${hasVeg ? '0.92' : '0.45'}"/>
      <!-- Top-right quarter: Protein (¼) -->
      <path d="M 46 8 A 36 36 0 0 1 80 42 L 46 42 Z" fill="${proteinColor}" opacity="${hasProtein || hasReady ? '0.92' : '0.45'}"/>
      <!-- Bottom-right quarter: Carbs (¼) -->
      <path d="M 46 46 L 80 46 A 36 36 0 0 1 46 80 Z" fill="${carbColor}" opacity="${hasCarb || hasReady ? '0.92' : '0.45'}"/>
    </svg>
  `;
}

export function renderFood(container, params = new URLSearchParams()) {
  const profile = getProfile();
  if (!profile) return;

  const tabParam = params.get('tab');
  if (tabParam === 'home' || tabParam === 'lunch') {
    uiState.tab = tabParam;
  }
  const mealParam = params.get('meal');
  if (mealParam === 'breakfast' || mealParam === 'lunch' || mealParam === 'dinner') {
    uiState.meal = mealParam;
  }
  if (!uiState.meal) {
    uiState.meal = defaultMealForHour();
  }
  if (uiState.budgetRub === null) {
    uiState.budgetRub = profile.dailyBudgetRub || 300;
  }

  const weights = getWeights();
  const latestWeight = weights.length ? weights[weights.length - 1].kg : profile.startWeightKg;
  const targets = calcTargets({ ...profile, currentWeightKg: latestWeight });
  const budgets = mealBudgets(targets.kcalTarget);
  const mealBudget = budgets[uiState.meal] || budgets.lunch;

  const pantryIds = getPantry();
  const pantrySet = new Set(pantryIds);
  const foodsById = Object.fromEntries(FOODS.map((f) => [f.id, f]));
  const plate = buildPlate(pantryIds, uiState.meal, mealBudget);

  const lunches = suggestLunches(uiState.budgetRub, {
    needsMicrowave: uiState.noMicrowave ? false : undefined,
    dateISO: todayISO(),
  });

  const mealNames = {
    breakfast: 'Завтрак',
    lunch: 'Обед',
    dinner: 'Ужин',
  };

  container.innerHTML = `
    <div class="screen-view stack-5">
      <header class="page-header">
        <div class="stack-3">
          <div class="page-header-inner">
            <div>
              <p class="page-date">Конструктор и наборы</p>
              <h1 class="t-large-title">Еда</h1>
            </div>
          </div>
          <div class="segmented" role="tablist" aria-label="Режим подбора еды">
            <button type="button" class="segmented-btn" role="tab" data-food-tab="home" aria-selected="${uiState.tab === 'home'}">Дома</button>
            <button type="button" class="segmented-btn" role="tab" data-food-tab="lunch" aria-selected="${uiState.tab === 'lunch'}">Обед</button>
          </div>
        </div>
      </header>

      ${
        uiState.tab === 'home'
          ? `
        <div class="meal-tabs" role="group" aria-label="Приём пищи">
          ${['breakfast', 'lunch', 'dinner']
            .map(
              (m) => `
            <button type="button" class="meal-tab" data-meal="${m}" aria-pressed="${uiState.meal === m}">
              ${mealNames[m]}
            </button>
          `
            )
            .join('')}
        </div>

        <section class="card stack-4" aria-label="Тарелка на приём пищи">
          <div class="plate-visual-card">
            ${plateDiagramSvg(plate.items, foodsById)}
            <div class="stack-2" style="gap:4px">
              <h2 class="t-section">Тарелка: ${mealNames[uiState.meal]}</h2>
              <p class="t-caption">½ овощи · ¼ белок · ¼ гарнир</p>
              <div class="row" style="gap:10px;flex-wrap:wrap">
                <span class="t-caption"><span class="dot dot-veg"></span> Овощи</span>
                <span class="t-caption"><span class="dot dot-protein"></span> Белок</span>
                <span class="t-caption"><span class="dot dot-carb"></span> Гарнир</span>
              </div>
            </div>
          </div>

          ${
            plate.items.length > 0
              ? `
            <div class="stack-2" style="gap:0">
              ${plate.items
                .map(
                  (it) => `
                <div class="plate-item">
                  <div class="stack-2" style="gap:2px">
                    <span class="t-body" style="font-weight:500">${escapeHtml(it.name)}</span>
                    <span class="t-caption">${escapeHtml(it.portionText)}</span>
                  </div>
                  <span class="t-caption t-num">~${Math.round(it.kcal)} ккал</span>
                </div>
              `
                )
                .join('')}
            </div>
            <div class="row-between">
              <span class="t-caption">Ориентир порции</span>
              <span class="t-caption t-num">~${Math.round(plate.totalKcal)} ккал (бюджет ${Math.round(mealBudget)})</span>
            </div>
          `
              : `
            <div class="card-recessed">
              <p class="t-subhead">Отметь ниже продукты, которые сейчас есть на кухне — соберём готовую тарелку с порциями в ложках, штуках и ладонях.</p>
            </div>
          `
          }

          ${
            plate.warnings.length > 0
              ? `<div class="card-recessed stack-2" style="gap:4px">
                  ${plate.warnings.map((w) => `<p class="t-caption" style="color:var(--warning)">${escapeHtml(w)}</p>`).join('')}
                </div>`
              : ''
          }

          ${
            plate.tips.length > 0
              ? `<div class="stack-2" style="gap:4px">
                  ${plate.tips.map((t) => `<p class="t-caption">${escapeHtml(t)}</p>`).join('')}
                </div>`
              : ''
          }
        </section>

        <section class="stack-4" aria-label="Продукты дома">
          <div class="row-between">
            <h2 class="section-label" style="margin:0">Что есть дома</h2>
            ${
              pantryIds.length > 0
                ? `<button type="button" class="btn btn-ghost btn-sm" id="btn-clear-pantry">Снять всё (${pantryIds.length})</button>`
                : ''
            }
          </div>

          ${CATEGORY_GROUPS.map((group) => {
            const items = FOODS.filter((f) => group.categories.includes(f.category));
            if (!items.length) return '';
            return `
              <div class="stack-2">
                <h3 class="pantry-category-title">${group.label}</h3>
                <div class="chip-group">
                  ${items
                    .map(
                      (f) => `
                    <button
                      type="button"
                      class="chip"
                      data-food-id="${escapeHtml(f.id)}"
                      aria-pressed="${pantrySet.has(f.id)}"
                    >
                      ${pantrySet.has(f.id) ? icon('check', { size: 15, strokeWidth: 2 }) : ''}
                      <span>${escapeHtml(f.name)}</span>
                    </button>
                  `
                    )
                    .join('')}
                </div>
              </div>
            `;
          }).join('')}
        </section>
      `
          : `
        <section class="card stack-3" aria-label="Фильтр обедов">
          <div class="field">
            <div class="row-between">
              <label class="field-label" for="lunch-budget-slider">Бюджет на обед</label>
              <span class="t-section t-num" id="lunch-budget-val">до ${uiState.budgetRub} ₽</span>
            </div>
            <input
              id="lunch-budget-slider"
              class="range-slider"
              type="range"
              min="0"
              max="500"
              step="10"
              value="${uiState.budgetRub}"
            >
          </div>

          <div class="switch-row">
            <label for="switch-no-micro" class="t-body">Без микроволновки</label>
            <button
              type="button"
              role="switch"
              id="switch-no-micro"
              class="switch"
              aria-checked="${uiState.noMicrowave}"
            >
              <span class="switch-track"><span class="switch-thumb"></span></span>
            </button>
          </div>
        </section>

        <section class="stack-3" aria-label="Варианты обеда">
          ${
            lunches.length > 0
              ? lunches
                  .map(
                    (lunch) => `
                <article class="card lunch-card">
                  <div class="row-between">
                    <span class="t-caption" style="font-weight:500;color:var(--accent-ink)">${escapeHtml(lunch.store)}</span>
                    <span class="t-section t-num">${lunch.totalRub === 0 ? '0 ₽' : `~${lunch.totalRub} ₽`}</span>
                  </div>
                  <h2 class="t-section">${escapeHtml(lunch.title)}</h2>
                  <div class="stack-2" style="gap:4px">
                    ${(lunch.items || [])
                      .map(
                        (it) => `
                      <div class="row-between t-subhead">
                        <span>${escapeHtml(it.name)}</span>
                        <span class="t-caption t-num" style="white-space:nowrap;flex-shrink:0">${it.priceRub === 0 ? 'дома' : `${it.priceRub} ₽`}</span>
                      </div>
                    `
                      )
                      .join('')}
                  </div>
                  <div class="lunch-meta">
                    <span>~${lunch.kcal} ккал</span>
                    <span>${lunch.proteinG} г белка</span>
                    <span class="row" style="gap:6px">
                      <span>Сытость</span>
                      <span class="satiety-dots" aria-label="${lunch.satiety} из 5">
                        ${[1, 2, 3, 4, 5].map((n) => `<span class="satiety-dot ${n <= lunch.satiety ? 'is-on' : ''}"></span>`).join('')}
                      </span>
                    </span>
                    ${lunch.needsMicrowave ? '<span>Нужна микроволновка</span>' : '<span>Можно холодным</span>'}
                  </div>
                  ${lunch.note ? `<p class="t-caption">${escapeHtml(lunch.note)}</p>` : ''}
                </article>
              `
                  )
                  .join('')
              : `
            <div class="card-recessed stack-2">
              <p class="t-body">Под эти параметры наборов не нашлось.</p>
              <p class="t-caption">Попробуй сдвинуть бюджет или отключить фильтр микроволновки.</p>
            </div>
          `
          }
          <p class="t-caption" style="padding:0 4px">Цены примерные (2026), в конкретном магазине могут немного отличаться.</p>
        </section>
      `
      }
    </div>
  `;

  container.querySelectorAll('[data-food-tab]').forEach((btn) => {
    btn.addEventListener('click', () => {
      uiState.tab = btn.dataset.foodTab;
      renderFood(container, new URLSearchParams());
    });
  });

  container.querySelectorAll('[data-meal]').forEach((btn) => {
    btn.addEventListener('click', () => {
      uiState.meal = btn.dataset.meal;
      renderFood(container, new URLSearchParams());
    });
  });

  container.querySelectorAll('[data-food-id]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = btn.dataset.foodId;
      const next = new Set(getPantry());
      if (next.has(id)) next.delete(id);
      else next.add(id);
      setPantry([...next]);
    });
  });

  const clearBtn = container.querySelector('#btn-clear-pantry');
  if (clearBtn) {
    clearBtn.addEventListener('click', () => {
      setPantry([]);
    });
  }

  const budgetSlider = container.querySelector('#lunch-budget-slider');
  if (budgetSlider) {
    const budgetValEl = container.querySelector('#lunch-budget-val');
    budgetSlider.addEventListener('input', () => {
      uiState.budgetRub = Number(budgetSlider.value);
      budgetValEl.textContent = `до ${uiState.budgetRub} ₽`;
    });
    budgetSlider.addEventListener('change', () => {
      uiState.budgetRub = Number(budgetSlider.value);
      renderFood(container, new URLSearchParams());
    });
  }

  const microSwitch = container.querySelector('#switch-no-micro');
  if (microSwitch) {
    microSwitch.addEventListener('click', () => {
      uiState.noMicrowave = !uiState.noMicrowave;
      renderFood(container, new URLSearchParams());
    });
  }
}
