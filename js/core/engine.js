import { FOODS, FOOD_BY_ID } from '../data/foods.js';
import { LUNCHES } from '../data/lunches.js';
import { CRAVINGS } from '../data/cravings.js';
import { TIPS } from '../data/tips.js';
import { FALLBACK_MEALS } from '../data/fallbacks.js';
import { STORES } from './store.js';

const MS_PER_DAY = 86400000;

function parseISODateUTC(iso) {
  if (typeof iso !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) {
    return null;
  }
  const [y, m, d] = iso.split('-').map(Number);
  return Date.UTC(y, m - 1, d);
}

function formatUTCISO(ms) {
  const d = new Date(ms);
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, '0');
  const day = String(d.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function addDaysISO(iso, days) {
  const ms = parseISODateUTC(iso);
  if (ms === null) return iso;
  return formatUTCISO(ms + days * MS_PER_DAY);
}

function diffDaysISO(fromISO, toISO) {
  const a = parseISODateUTC(fromISO);
  const b = parseISODateUTC(toISO);
  if (a === null || b === null) return 0;
  return Math.round((b - a) / MS_PER_DAY);
}

function extractDateISO(value) {
  if (typeof value !== 'string') return null;
  const match = value.match(/^(\d{4}-\d{2}-\d{2})/);
  return match ? match[1] : null;
}

function hashString(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function parseTimeMin(hhmm, fallback = 540) {
  if (typeof hhmm !== 'string') return fallback;
  const match = hhmm.match(/^(\d{1,2}):(\d{2})$/);
  if (!match) return fallback;
  const h = Math.min(23, Math.max(0, Number(match[1])));
  const m = Math.min(59, Math.max(0, Number(match[2])));
  return h * 60 + m;
}

function wrap1440(min) {
  return ((Math.round(min) % 1440) + 1440) % 1440;
}

function formatHHMM(min) {
  const w = wrap1440(min);
  const h = Math.floor(w / 60);
  const m = w % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

function toExtendedMin(clockMin, boundaryHour = 5) {
  const boundaryMin = boundaryHour * 60;
  return clockMin < boundaryMin ? clockMin + 1440 : clockMin;
}

function fromExtendedMin(extMin) {
  const rounded = Math.round(extMin);
  const dayOffset = rounded >= 1440 ? 1 : 0;
  return {
    time: formatHHMM(rounded),
    dayOffset,
  };
}

function sleepDurationHours(bedHHMM, wakeHHMM) {
  const bed = parseTimeMin(bedHHMM, 60);
  const wake = parseTimeMin(wakeHHMM, 540);
  const diffMin = ((wake - bed) + 1440) % 1440;
  return Math.round((diffMin / 60) * 10) / 10;
}

function storeLabel(storeId) {
  return STORES[storeId] || 'магазин у дома';
}

function formatUnit(amount, unit) {
  const clean = Number.isInteger(amount) ? String(amount) : String(amount).replace('.', ',');
  const isHalf = !Number.isInteger(amount);
  const mod10 = amount % 10;
  const mod100 = amount % 100;

  if (unit === 'шт' || unit === 'ст. л.' || unit === 'ч. л.') {
    return `${clean} ${unit}`;
  }
  if (unit === 'половник') {
    if (isHalf) return `${clean} половника`;
    if (mod10 === 1 && mod100 !== 11) return `${clean} половник`;
    if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return `${clean} половника`;
    return `${clean} половников`;
  }
  if (unit === 'ломтик' || unit === 'кусок') {
    if (unit === 'ломтик') {
      if (isHalf) return `${clean} ломтика`;
      if (mod10 === 1 && mod100 !== 11) return `${clean} ломтик`;
      if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return `${clean} ломтика`;
      return `${clean} ломтиков`;
    }
    if (isHalf) return `${clean} куска`;
    if (mod10 === 1 && mod100 !== 11) return `${clean} кусок`;
    if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return `${clean} куска`;
    return `${clean} кусков`;
  }
  if (unit === 'ладонь') {
    if (isHalf) return `${clean} ладони`;
    if (mod10 === 1 && mod100 !== 11) return `${clean} ладонь`;
    if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return `${clean} ладони`;
    return `${clean} ладоней`;
  }
  if (unit === 'стакан') {
    if (isHalf) return `${clean} стакана`;
    if (mod10 === 1 && mod100 !== 11) return `${clean} стакан`;
    if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return `${clean} стакана`;
    return `${clean} стаканов`;
  }
  if (unit === 'горсть') {
    if (isHalf) return `${clean} горсти`;
    if (mod10 === 1 && mod100 !== 11) return `${clean} горсть`;
    if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return `${clean} горсти`;
    return `${clean} горстей`;
  }
  return `${clean} ${unit}`;
}

export function calcTargets(profile) {
  const sex = profile?.sex === 'f' ? 'f' : 'm';
  const age = Number(profile?.age) || 18;
  const heightCm = Number(profile?.heightCm) || 170;
  const weightKg = Number(profile?.currentWeightKg ?? profile?.startWeightKg) || 70;
  const goalWeightKg = Number(profile?.goalWeightKg ?? weightKg) || weightKg;

  const bmrRaw =
    sex === 'm'
      ? 10 * weightKg + 6.25 * heightCm - 5 * age + 5
      : 10 * weightKg + 6.25 * heightCm - 5 * age - 161;

  const bmr = Math.round(bmrRaw);
  const tdee = Math.round(bmrRaw * 1.3);

  const rawDeficit = tdee * 0.2;
  const deficit = Math.min(700, Math.max(400, rawDeficit));
  const floor = sex === 'f' ? 1500 : 1800;
  const kcalTarget = Math.max(floor, Math.round(tdee - deficit));

  const proteinG = Math.round(goalWeightKg * 1.2);
  const heightM = heightCm / 100;
  const bmi = Math.round((weightKg / (heightM * heightM)) * 10) / 10;

  let bmiLabel = 'Норма';
  if (bmi < 18.5) bmiLabel = 'Недостаточная масса';
  else if (bmi < 25) bmiLabel = 'Норма';
  else if (bmi < 30) bmiLabel = 'Избыточная масса';
  else bmiLabel = 'Ожирение';

  const minLoss = Math.round(weightKg * 0.005 * 100) / 100;
  const maxLoss = Math.round(weightKg * 0.01 * 100) / 100;

  return {
    bmr,
    tdee,
    kcalTarget,
    proteinG,
    bmi,
    bmiLabel,
    weeklyLossKg: [minLoss, maxLoss],
  };
}

export function mealBudgets(kcalTarget) {
  const total = Math.max(0, Number(kcalTarget) || 0);
  return {
    breakfast: Math.round(total * 0.2),
    lunch: Math.round(total * 0.35),
    dinner: Math.round(total * 0.35),
    snack: Math.round(total * 0.1),
  };
}

export function weightTrend(weights) {
  if (!Array.isArray(weights) || weights.length === 0) return [];
  const sorted = [...weights]
    .filter((w) => w && typeof w.date === 'string' && Number.isFinite(Number(w.kg)))
    .map((w) => ({ date: w.date, kg: Number(w.kg) }))
    .sort((a, b) => a.date.localeCompare(b.date));

  const alpha = 0.1;
  const result = [];
  for (let i = 0; i < sorted.length; i++) {
    const kg = sorted[i].kg;
    const rawTrend = i === 0 ? kg : result[i - 1]._rawTrend + alpha * (kg - result[i - 1]._rawTrend);
    result.push({
      date: sorted[i].date,
      kg,
      trend: Math.round(rawTrend * 100) / 100,
      _rawTrend: rawTrend,
    });
  }

  return result.map(({ date, kg, trend }) => ({ date, kg, trend }));
}

export function weeklyRate(weights) {
  const trended = weightTrend(weights);
  if (trended.length < 2) return null;

  const last = trended[trended.length - 1];
  const cutoff = addDaysISO(last.date, -14);
  const windowPoints = trended.filter((p) => p.date >= cutoff);

  if (windowPoints.length < 2) return null;

  const first = windowPoints[0];
  const days = diffDaysISO(first.date, last.date);
  if (days < 3) return null;

  const rate = ((last.trend - first.trend) / days) * 7;
  return Math.round(rate * 100) / 100;
}

export function projection(weights, goalKg) {
  const target = Number(goalKg);
  if (!Number.isFinite(target) || target <= 0) return null;

  const trended = weightTrend(weights);
  if (trended.length < 2) return null;

  const last = trended[trended.length - 1];
  const rate = weeklyRate(weights);
  if (rate === null || rate === 0) return null;

  const diff = target - last.trend;
  if (Math.abs(diff) <= 0.1) return last.date;

  if (diff < 0 && rate >= 0) return null;
  if (diff > 0 && rate <= 0) return null;

  const dailyRate = rate / 7;
  const daysNeeded = Math.ceil(diff / dailyRate);
  if (!Number.isFinite(daysNeeded) || daysNeeded < 0 || daysNeeded > 365 * 5) {
    return null;
  }

  return addDaysISO(last.date, daysNeeded);
}

export function stepGoal(profile, steps, dateISO) {
  const baseline = Math.max(0, Number(profile?.baselineSteps) || 0);
  let goal = Math.min(10000, Math.max(baseline + 500, 4500));

  const targetDate = extractDateISO(dateISO) || '2026-01-01';
  const stepList = Array.isArray(steps)
    ? steps.filter((s) => s && extractDateISO(s.date) && Number.isFinite(Number(s.steps)))
    : [];

  const stepMap = new Map();
  let earliestStepDate = null;
  for (const s of stepList) {
    const d = extractDateISO(s.date);
    stepMap.set(d, Number(s.steps));
    if (!earliestStepDate || d < earliestStepDate) {
      earliestStepDate = d;
    }
  }

  const createdDate = extractDateISO(profile?.createdAt);
  let anchor = null;
  if (createdDate && earliestStepDate) {
    anchor = createdDate < earliestStepDate ? createdDate : earliestStepDate;
  } else {
    anchor = createdDate || earliestStepDate;
  }

  if (anchor && anchor < targetDate) {
    let weekStart = anchor;
    while (true) {
      const weekEnd = addDaysISO(weekStart, 6);
      if (weekEnd >= targetDate) break;

      let metDays = 0;
      for (let i = 0; i < 7; i++) {
        const d = addDaysISO(weekStart, i);
        const count = stepMap.get(d) || 0;
        if (count >= goal) {
          metDays += 1;
        }
      }
      if (metDays >= 4) {
        goal = Math.min(10000, goal + 500);
      }
      weekStart = addDaysISO(weekStart, 7);
    }
  }

  const ms = parseISODateUTC(targetDate);
  const dayOfWeek = ms !== null ? new Date(ms).getUTCDay() : 1;
  const isWeekend = dayOfWeek === 0 || dayOfWeek === 6;
  const weekendMin = Math.max(3000, Math.round(0.6 * goal));

  return { goal, weekendMin, isWeekend };
}

export function streak(dayLogs, todayISO) {
  const logs = dayLogs && typeof dayLogs === 'object' ? dayLogs : {};
  const today = extractDateISO(todayISO);
  if (!today) return { current: 0, best: 0 };

  const checkedDates = Object.entries(logs)
    .filter(([date, log]) => extractDateISO(date) && date <= today && log && log.checkIn === true)
    .map(([date]) => date)
    .sort();

  if (checkedDates.length === 0) {
    return { current: 0, best: 0 };
  }

  let cur = 0;
  let best = 0;
  let misses = 0;
  const start = checkedDates[0];
  const totalDays = diffDaysISO(start, today);

  for (let i = 0; i <= totalDays; i++) {
    const d = addDaysISO(start, i);
    const done = logs[d]?.checkIn === true;
    if (done) {
      cur += 1;
      misses = 0;
      if (cur > best) best = cur;
    } else {
      misses += 1;
      if (misses >= 2) {
        cur = 0;
      }
    }
  }

  return { current: cur, best };
}

function kcalForUnits(food, units) {
  return Math.round((units * food.gramsPerUnit * food.kcalPer100) / 100);
}

function scaleFoodToKcal(food, targetKcal) {
  const kcalPerUnit = (food.gramsPerUnit * food.kcalPer100) / 100;
  if (kcalPerUnit <= 0) {
    return { units: food.portion.default, kcal: 0 };
  }
  const halfStep = food.unit === 'половник' || food.unit === 'ладонь' || food.unit === 'стакан';
  const step = halfStep ? 0.5 : 1;
  const minUnits = halfStep ? 0.5 : 1;
  const maxUnits = Math.max(minUnits, food.portion.max);

  const raw = targetKcal / kcalPerUnit;
  let units = Math.round(raw / step) * step;
  units = Math.max(minUnits, Math.min(maxUnits, units));
  return { units, kcal: kcalForUnits(food, units) };
}

function formatPortion(food, units) {
  const base = formatUnit(units, food.unit);
  const grams = Math.round(units * food.gramsPerUnit);
  return `${base} (~${grams} г)`;
}

function pickFirst(candidates, preferredIds) {
  for (const id of preferredIds) {
    const found = candidates.find((f) => f.id === id);
    if (found) return found;
  }
  return candidates[0] || null;
}

export function buildPlate(pantryIds, meal = 'lunch', kcalBudget = 550) {
  const ids = Array.isArray(pantryIds) ? pantryIds : [];
  const budget = Math.max(150, Number(kcalBudget) || 550);
  const availableSet = new Set(ids);
  const pantryFoods = FOODS.filter((f) => availableSet.has(f.id));

  if (pantryFoods.length === 0) {
    return {
      items: [],
      tips: ['Отметь продукты, которые есть дома — соберём понятную тарелку без подсчёта калорий.'],
      totalKcal: 0,
      warnings: ['Дома пока не выбраны продукты.'],
    };
  }

  const items = [];
  const tips = [];
  const warnings = [];
  const usedIds = new Set();

  function addItem(food, units, customName = null) {
    if (!food || usedIds.has(food.id)) return 0;
    usedIds.add(food.id);
    const kcal = kcalForUnits(food, units);
    items.push({
      foodId: food.id,
      name: customName || food.name,
      portionText: formatPortion(food, units),
      kcal,
    });
    if (food.note && !tips.includes(food.note)) {
      tips.push(food.note);
    }
    return kcal;
  }

  const sauces = pantryFoods.filter((f) => f.category === 'sauce');
  let reservedSauceKcal = 0;
  let sauceToAdd = null;

  if (sauces.some((s) => s.id === 'mayo')) {
    const lightInPantry =
      sauces.find((s) => s.id === 'ketchup' || s.id === 'mustard') ||
      pantryFoods.find((f) => f.id === 'smetana');
    const replacement = lightInPantry || FOOD_BY_ID.smetana;
    sauceToAdd = {
      food: replacement,
      units: 1,
      name: `${replacement.name} (вместо майонеза)`,
    };
    reservedSauceKcal = kcalForUnits(replacement, 1);
    tips.push('Майонез заменили на 1 ст. л. сметаны или кетчупа — вкус сохраняется, а калорий заметно меньше.');
  } else if (sauces.length > 0) {
    const chosenSauce = sauces.find((s) => s.id === 'ketchup') || sauces[0];
    sauceToAdd = { food: chosenSauce, units: 1, name: chosenSauce.name };
    reservedSauceKcal = kcalForUnits(chosenSauce, 1);
  }

  const vegs = pantryFoods.filter((f) => f.category === 'veg');
  const proteins = pantryFoods.filter((f) => f.category === 'protein');
  const dairy = pantryFoods.filter((f) => f.category === 'dairy' && f.id !== 'smetana');
  const carbs = pantryFoods.filter((f) => f.category === 'carb');
  const breads = pantryFoods.filter((f) => f.category === 'bread');
  const fruits = pantryFoods.filter((f) => f.category === 'fruit');
  const ready = pantryFoods.filter((f) => f.category === 'ready');

  const workingBudget = Math.max(120, budget - reservedSauceKcal);

  if (meal === 'snack') {
    const snackPool = [
      ...dairy,
      ...fruits,
      ...vegs,
      ...proteins.filter((p) => p.id === 'eggs'),
    ];
    const mainSnack =
      pickFirst(snackPool, ['cottage_cheese', 'kefir', 'eggs', 'apple', 'cucumbers', 'banana']) ||
      pantryFoods.find((f) => f.category !== 'sauce') ||
      pantryFoods[0];

    const scaled = scaleFoodToKcal(mainSnack, workingBudget);
    addItem(mainSnack, scaled.units);

    if (mainSnack.category === 'sweet' && mainSnack.swap && FOOD_BY_ID[mainSnack.swap]) {
      tips.push(`Если хочется перекуса полегче, замени ${mainSnack.name.toLowerCase()} на: ${FOOD_BY_ID[mainSnack.swap].name.toLowerCase()}.`);
    }
    if (sauceToAdd && items.length > 0 && mainSnack.category !== 'fruit' && mainSnack.category !== 'sweet') {
      addItem(sauceToAdd.food, sauceToAdd.units, sauceToAdd.name);
    }

    return {
      items,
      tips,
      totalKcal: items.reduce((sum, it) => sum + it.kcal, 0),
      warnings,
    };
  }

  if (meal === 'breakfast') {
    const breakfastProtein = pickFirst(
      [...proteins, ...dairy, ...ready.filter((r) => r.id === 'syrniki')],
      ['eggs', 'cottage_cheese', 'syrniki', 'cheese', 'boiled_sausage', 'kefir', 'milk'],
    );
    const breakfastCarb = pickFirst(
      [...carbs, ...breads, ...ready.filter((r) => r.id === 'pancakes')],
      ['oatmeal', 'rye_bread', 'white_bread', 'baton', 'pancakes', 'buckwheat'],
    );
    const breakfastFresh = pickFirst([...fruits, ...vegs], ['apple', 'banana', 'cucumbers', 'tomatoes']);

    let remaining = workingBudget;
    if (breakfastFresh) {
      const s = scaleFoodToKcal(breakfastFresh, Math.round(workingBudget * 0.2));
      remaining -= addItem(breakfastFresh, s.units);
    }
    if (breakfastProtein) {
      const pTarget = breakfastCarb ? Math.round(remaining * 0.5) : remaining;
      const s = scaleFoodToKcal(breakfastProtein, pTarget);
      remaining -= addItem(breakfastProtein, s.units);
    }
    if (breakfastCarb && remaining > 40) {
      const s = scaleFoodToKcal(breakfastCarb, remaining);
      addItem(breakfastCarb, s.units);
    }
    if (items.length === 0) {
      const fallback = pantryFoods.find((f) => f.category !== 'sauce') || pantryFoods[0];
      const s = scaleFoodToKcal(fallback, workingBudget);
      addItem(fallback, s.units);
    }
    if (!breakfastProtein) {
      const highestProtein = [...pantryFoods]
        .filter((f) => f.category !== 'sauce')
        .sort((a, b) => b.proteinPer100 - a.proteinPer100)[0];
      if (highestProtein && !usedIds.has(highestProtein.id)) {
        const s = scaleFoodToKcal(highestProtein, Math.round(workingBudget * 0.4));
        addItem(highestProtein, s.units);
      }
      warnings.push('Утром не хватает белка — если есть яйца, творог или сыр, добавь их к завтраку.');
    }
    if (sauceToAdd && !items.some((i) => i.foodId === 'oatmeal')) {
      addItem(sauceToAdd.food, sauceToAdd.units, sauceToAdd.name);
    }

    return {
      items,
      tips,
      totalKcal: items.reduce((sum, it) => sum + it.kcal, 0),
      warnings,
    };
  }

  const hasSeparatePlate = proteins.length > 0 && (carbs.length > 0 || breads.length > 0);

  if (ready.length > 0 && !hasSeparatePlate) {
    const dish = pickFirst(ready, ['borsch', 'shchi', 'chicken_soup', 'pea_soup', 'plov', 'pelmeni', 'vareniki', 'syrniki', 'pizza', 'pancakes']);
    let remaining = workingBudget;

    if (vegs.length > 0) {
      const veg = pickFirst(vegs, ['cucumbers', 'tomatoes', 'cabbage_fresh', 'sauerkraut', 'carrots']);
      const vegScaled = scaleFoodToKcal(veg, Math.round(workingBudget * 0.15));
      remaining -= addItem(veg, vegScaled.units);
    } else {
      warnings.push('Дома не отмечены овощи — добавь к готовому блюду огурец, помидор или капусту для объёма.');
    }

    const needsExtraProtein = dish.proteinPer100 < 6;
    if (needsExtraProtein && proteins.length === 0 && dairy.length > 0) {
      const pDairy = pickFirst(dairy, ['cottage_cheese', 'cheese', 'kefir']);
      if (pDairy) {
        const ps = scaleFoodToKcal(pDairy, Math.round(remaining * 0.3));
        remaining -= addItem(pDairy, ps.units);
      }
    }

    const dishScaled = scaleFoodToKcal(dish, Math.max(120, remaining));
    addItem(dish, dishScaled.units);

    const isSoup = dish.unit === 'половник';
    if (isSoup && breads.length > 0) {
      const br = pickFirst(breads, ['rye_bread', 'white_bread', 'baton']);
      addItem(br, 1);
    }

    if (dish.swap && FOOD_BY_ID[dish.swap]) {
      tips.push(`Альтернатива: ${FOOD_BY_ID[dish.swap].name.toLowerCase()} даёт больше белка на ту же порцию.`);
    }
    if (sauceToAdd) {
      addItem(sauceToAdd.food, sauceToAdd.units, sauceToAdd.name);
    }

    return {
      items,
      tips,
      totalKcal: items.reduce((sum, it) => sum + it.kcal, 0),
      warnings,
    };
  }

  let vegKcal = 0;
  if (vegs.length > 0) {
    const veg = pickFirst(vegs, ['cucumbers', 'tomatoes', 'cabbage_fresh', 'sauerkraut', 'carrots']);
    const vegScaled = scaleFoodToKcal(veg, Math.round(workingBudget * 0.18));
    vegKcal = addItem(veg, vegScaled.units);
    tips.push('Половину тарелки заполни овощами — это даст объём и поможет наесться меньшим количеством калорий.');
  } else {
    warnings.push('Дома не отмечены овощи — если есть огурец, помидор или капуста, заполни ими половину тарелки.');
  }

  const remainingAfterVeg = Math.max(100, workingBudget - vegKcal);

  let proteinFood = pickFirst(proteins, [
    'chicken_breast',
    'chicken',
    'fish_canned',
    'cutlets',
    'eggs',
    'tushonka',
    'boiled_sausage',
    'sausages',
    'sardelki',
    'smoked_sausage',
  ]);

  if (!proteinFood) {
    const candidates = pantryFoods
      .filter((f) => f.category !== 'veg' && f.category !== 'sauce' && f.category !== 'sweet' && f.proteinPer100 > 0)
      .sort((a, b) => b.proteinPer100 - a.proteinPer100 || a.kcalPer100 - b.kcalPer100);
    proteinFood = candidates[0] || null;
    if (proteinFood) {
      warnings.push(
        `Отдельного мясного/яичного белка нет — взяли самый белковый вариант из доступного (${proteinFood.name}).`,
      );
    } else {
      warnings.push('В списке нет источников белка — добавь яйца, курицу, творог или рыбные консервы.');
    }
  } else if (proteinFood.swap && FOOD_BY_ID[proteinFood.swap]) {
    tips.push(
      `Если будет возможность, ${proteinFood.name.toLowerCase()} лучше чаще менять на: ${FOOD_BY_ID[proteinFood.swap].name.toLowerCase()}.`,
    );
  }

  const carbPool = [...carbs, ...breads].filter((f) => !proteinFood || f.id !== proteinFood.id);
  const carbFood = pickFirst(carbPool, [
    'buckwheat',
    'boiled_potato',
    'rice',
    'pasta',
    'oatmeal',
    'mashed_potato',
    'rye_bread',
    'white_bread',
    'baton',
    'fried_potato',
  ]);

  if (proteinFood && carbFood) {
    const pBudget = Math.round(remainingAfterVeg * 0.5);
    const pScaled = scaleFoodToKcal(proteinFood, pBudget);
    const usedP = addItem(proteinFood, pScaled.units);

    const cBudget = Math.max(80, remainingAfterVeg - usedP);
    const cScaled = scaleFoodToKcal(carbFood, cBudget);
    addItem(carbFood, cScaled.units);

    if (carbFood.swap && FOOD_BY_ID[carbFood.swap]) {
      tips.push(`Совет по гарниру: ${FOOD_BY_ID[carbFood.swap].name.toLowerCase()} легче по калориям, чем ${carbFood.name.toLowerCase()}.`);
    }
  } else if (proteinFood) {
    const pScaled = scaleFoodToKcal(proteinFood, remainingAfterVeg);
    addItem(proteinFood, pScaled.units);
  } else if (carbFood) {
    const cScaled = scaleFoodToKcal(carbFood, remainingAfterVeg);
    addItem(carbFood, cScaled.units);
  } else {
    const anyLeft = pantryFoods.find((f) => !usedIds.has(f.id) && f.category !== 'sauce');
    if (anyLeft) {
      const s = scaleFoodToKcal(anyLeft, remainingAfterVeg);
      addItem(anyLeft, s.units);
    }
  }

  if (sauceToAdd) {
    addItem(sauceToAdd.food, sauceToAdd.units, sauceToAdd.name);
  }

  return {
    items,
    tips,
    totalKcal: items.reduce((sum, it) => sum + it.kcal, 0),
    warnings,
  };
}

export function suggestLunches(budgetRub = 300, options = {}) {
  const budget = Math.max(0, Number(budgetRub) || 0);
  const { needsMicrowave, dateISO = '2026-01-01', stores } = options || {};
  const seedBase = extractDateISO(dateISO) || '2026-01-01';
  const storeFilter = Array.isArray(stores) && stores.length > 0 ? new Set(stores) : null;

  const eligible = LUNCHES.filter((lunch) => {
    if (lunch.totalRub > budget) return false;
    if (needsMicrowave === false && lunch.needsMicrowave) return false;
    if (storeFilter && lunch.store !== 'home' && lunch.store !== 'any' && !storeFilter.has(lunch.store)) {
      return false;
    }
    return true;
  });

  const ranked = [...eligible].sort((a, b) => {
    if (b.satiety !== a.satiety) return b.satiety - a.satiety;
    const ha = hashString(`${seedBase}:${a.id}`);
    const hb = hashString(`${seedBase}:${b.id}`);
    if (ha !== hb) return ha - hb;
    return a.totalRub - b.totalRub;
  });

  return ranked.slice(0, 5);
}

export function cravingPlan(hour = 20, pantryIds = [], kcalLeft = 250, options = {}) {
  const h = Number.isFinite(Number(hour)) ? Number(hour) : 20;
  const isNight = Boolean(options?.afterKitchenClosed) || (h >= 0 && h < 5);
  const isEvening = h >= 18 || h < 5;
  const available = new Set(Array.isArray(pantryIds) ? pantryIds : []);
  const budget = Number.isFinite(Number(kcalLeft)) ? Number(kcalLeft) : 250;

  let steps;
  if (isNight) {
    const wakeNote = options?.wakeTomorrow
      ? ` Завтра подъём в ${options.wakeTomorrow} — сон сейчас важнее плотной еды.`
      : ' Сон сейчас поможет завтра контролировать аппетит спокойнее.';
    steps = [
      {
        title: 'Ночной голод или усталость?',
        text: `Ночью мозг часто просит быстрой энергии просто потому, что пора спать.${wakeNote}`,
      },
      {
        title: 'Тёплый чай или стакан воды',
        text: 'Выпей стакан воды или несладкого тёплого чая и отойди от кухни на несколько минут.',
      },
      {
        title: 'Пауза 10 минут',
        text: 'Если через 10 минут желудок всё ещё реально пустой — выбери лёгкий перекус ниже и сразу ложись отдыхать.',
        timerSec: 600,
      },
      {
        title: 'Лёгкий перекус без чувства вины',
        text: 'Кефир, немного творога или огурец снимут голод и не помешают заснуть. Никаких самообвинений.',
      },
    ];
  } else {
    steps = CRAVINGS.steps.map((step) => {
      const out = {
        title: step.title,
        text: isEvening && step.eveningText ? step.eveningText : step.text,
      };
      if (typeof step.timerSec === 'number') {
        out.timerSec = step.timerSec;
      }
      return out;
    });
  }

  const sortedSnacks = [...CRAVINGS.snackOptions].sort((a, b) => {
    const aInPantry = a.foodId && available.has(a.foodId) ? 1 : 0;
    const bInPantry = b.foodId && available.has(b.foodId) ? 1 : 0;
    if (bInPantry !== aInPantry) return bInPantry - aInPantry;

    if (isNight) {
      return a.kcal - b.kcal;
    }

    const aFits = budget > 0 ? (a.kcal <= budget ? 1 : 0) : 1;
    const bFits = budget > 0 ? (b.kcal <= budget ? 1 : 0) : 1;
    if (bFits !== aFits) return bFits - aFits;

    return b.proteinG - a.proteinG;
  });

  const snackOptions = sortedSnacks.slice(0, 4).map((s) => ({
    name: s.foodId && available.has(s.foodId) ? `${s.name} (есть дома)` : s.name,
    portionText: s.portionText,
    kcal: s.kcal,
  }));

  return { steps, snackOptions };
}

export function dailyTip(dateISO) {
  if (!TIPS.length) return '';
  const d = extractDateISO(dateISO) || '2026-01-01';
  const idx = hashString(d) % TIPS.length;
  return TIPS[idx];
}

// ============================================================
// v2 Engine: sleepPlan, lunchStrategy, planDay, fallbackMeals,
//            shopOnWayHome, weekBudget
// ============================================================

export function sleepPlan(routine, sleepLogs, tomorrowSchedule, todayISO) {
  const r = routine || {};
  const boundaryHour = Number.isFinite(Number(r.dayBoundaryHour)) ? Number(r.dayBoundaryHour) : 5;
  const commuteMin = Number.isFinite(Number(r.commuteMin)) ? Number(r.commuteMin) : 30;
  const defaultBedExt = toExtendedMin(parseTimeMin(r.bedTime || '01:00', 60), boundaryHour);
  const defaultWakeMin = parseTimeMin(r.wakeTime || '09:00', 540);
  const targetBedExt = toExtendedMin(parseTimeMin(r.targetBedTime || '00:00', 0), boundaryHour);
  const targetWakeMin = parseTimeMin(r.targetWakeTime || '08:00', 480);

  const today = extractDateISO(todayISO);
  const validLogs = Array.isArray(sleepLogs)
    ? sleepLogs
        .filter((l) => l && extractDateISO(l.date) && typeof l.bed === 'string' && typeof l.wake === 'string')
        .filter((l) => !today || extractDateISO(l.date) <= today)
        .sort((a, b) => a.date.localeCompare(b.date))
    : [];

  const recent7 = validLogs.slice(-7);

  let avgBedExt = defaultBedExt;
  let avgWakeMin = defaultWakeMin;
  let avgSleepH = sleepDurationHours(r.bedTime || '01:00', r.wakeTime || '09:00');

  if (recent7.length > 0) {
    avgBedExt = Math.round(
      recent7.reduce((sum, l) => sum + toExtendedMin(parseTimeMin(l.bed), boundaryHour), 0) / recent7.length,
    );
    avgWakeMin = Math.round(
      recent7.reduce((sum, l) => sum + parseTimeMin(l.wake), 0) / recent7.length,
    );
    avgSleepH =
      Math.round(
        (recent7.reduce((sum, l) => sum + sleepDurationHours(l.bed, l.wake), 0) / recent7.length) * 10,
      ) / 10;
  }

  // Soft shift: -15 min per every 3 days goal was met, capped at targetBedTime and <= 1h per step
  let metDays = 0;
  let runningTarget = defaultBedExt;
  for (const log of validLogs) {
    const bedExt = toExtendedMin(parseTimeMin(log.bed), boundaryHour);
    if (bedExt <= runningTarget + 10) {
      metDays += 1;
      if (metDays % 3 === 0) {
        runningTarget = Math.max(targetBedExt, runningTarget - 15);
      }
    }
  }
  const earnedShiftMin = Math.min(60, Math.floor(metDays / 3) * 15);
  let gradualTargetExt = Math.max(targetBedExt, avgBedExt - earnedShiftMin);

  const hasClassesTomorrow = tomorrowSchedule?.type === 'college' && Boolean(tomorrowSchedule.start);
  const wakeTomorrowMin = hasClassesTomorrow
    ? wrap1440(parseTimeMin(tomorrowSchedule.start) - commuteMin - 45)
    : targetWakeMin;

  const wakeNextDayExt = wakeTomorrowMin + 1440;
  const bedByExt = wakeNextDayExt - 8 * 60;
  const minBedByExt = wakeNextDayExt - 7 * 60;

  let tonightTargetExt = gradualTargetExt;
  let message = '';

  if (hasClassesTomorrow) {
    const gapToIdeal = avgBedExt - bedByExt;
    if (bedByExt > gradualTargetExt) {
      // Tomorrow's classes start late: don't push bedtime even later than the user's gradual target
      tonightTargetExt = gradualTargetExt;
      message =
        `Завтра пары поздно (в ${tomorrowSchedule.start}, крайний подъём ${formatHHMM(wakeTomorrowMin)}). ` +
        `Чтобы не откатывать режим ещё позже, держи ориентир отбоя около ${formatHHMM(tonightTargetExt)}.`;
    } else if (gapToIdeal > 60) {
      // Gap > 1h: never demand more than 1h shift at once; be honest about sleep hours & suggest minBedBy
      tonightTargetExt = Math.max(bedByExt, avgBedExt - 60);
      const expectedSleepH = Math.max(
        1,
        Math.round(((wakeNextDayExt - tonightTargetExt) / 60) * 10) / 10,
      );
      message =
        `Завтра пары в ${tomorrowSchedule.start} — вставать в ${formatHHMM(wakeTomorrowMin)}. ` +
        `До полного сна (${formatHHMM(bedByExt)}) разрыв больше часа, резко сдвинуться тяжело. ` +
        `Если лечь к ${formatHHMM(tonightTargetExt)}, выйдет около ${expectedSleepH} ч сна; ` +
        `минимум для 7 часов — ${formatHHMM(minBedByExt)}.`;
    } else {
      tonightTargetExt = Math.min(gradualTargetExt, bedByExt);
      tonightTargetExt = Math.max(tonightTargetExt, avgBedExt - 60);
      message =
        `Завтра пары в ${tomorrowSchedule.start} — вставать в ${formatHHMM(wakeTomorrowMin)}. ` +
        `Ложись до ${formatHHMM(tonightTargetExt)} (минимум — до ${formatHHMM(minBedByExt)}).`;
    }
  } else {
    tonightTargetExt = Math.max(targetBedExt, Math.max(avgBedExt - 60, gradualTargetExt));
    message =
      `Завтра без ранних пар. Спокойный ориентир отбоя на сегодня — около ${formatHHMM(tonightTargetExt)}, ` +
      `чтобы не сбивать режим (сдвиг по 15 мин каждые 3 удачных дня).`;
  }

  return {
    avgBed: formatHHMM(avgBedExt),
    avgWake: formatHHMM(avgWakeMin),
    avgSleepH,
    wakeTomorrow: formatHHMM(wakeTomorrowMin),
    bedBy: formatHHMM(bedByExt),
    minBedBy: formatHHMM(minBedByExt),
    tonightTarget: formatHHMM(tonightTargetExt),
    message,
  };
}

export function lunchStrategy(schedule, routine, places) {
  if (!schedule || schedule.type !== 'college' || !schedule.start || !schedule.end) {
    return {
      mode: 'home',
      reason: 'Сегодня без пар — спокойно пообедай дома по правилу тарелки.',
    };
  }

  const startMin = parseTimeMin(schedule.start, 510);
  const endMin = parseTimeMin(schedule.end, 840);
  const commuteMin = Number.isFinite(Number(routine?.commuteMin)) ? Number(routine.commuteMin) : 30;
  const canteenEnabled = Boolean(places?.canteen?.enabled);
  const closesMin = parseTimeMin(places?.canteen?.closes || '15:00', 900);
  const deadlineMin = Math.max(690, closesMin - 20);
  const deadline = formatHHMM(deadlineMin);

  const collegeStores = Array.isArray(places?.collegeStores) ? places.collegeStores : [];
  const preferStoreMode =
    collegeStores.length === 0 || collegeStores.includes('pyaterochka') ? 'pyaterochka' : 'lunchbox';

  const durationMin = Math.max(0, endMin - startMin);

  // Evening classes: start >= closes - 30 min (e.g., 15:30 when canteen closes 15:00)
  if (startMin >= closesMin - 30) {
    const leaveTime = formatHHMM(startMin - commuteMin - 10);
    if (durationMin >= 240) {
      return {
        mode: 'home-before',
        backup: preferStoreMode,
        reason: `Пары начинаются поздно (${schedule.start}) — плотно пообедай дома до выхода (${leaveTime}), а на вечерние пары возьми перекус или зайди в Пятёрочку.`,
      };
    }
    return {
      mode: 'home-before',
      backup: 'lunchbox',
      reason: `Пары вечером (${schedule.start}) — пообедай дома до выхода (${leaveTime}).`,
    };
  }

  // Very early short classes ending before 11:30
  if (endMin <= 11 * 60 + 30) {
    return {
      mode: 'home',
      reason: `Пары заканчиваются рано (${schedule.end}) — успеешь спокойно пообедать дома.`,
    };
  }

  // Check canteen window: student is at college during 11:30 .. (closes - 20 min)
  const inCanteenWindow = startMin <= deadlineMin - 20 && endMin >= 11 * 60 + 30;
  if (canteenEnabled && inCanteenWindow) {
    // Midday start (e.g. 13:00–18:30): can eat in canteen before deadline OR at home before leaving
    if (startMin >= 12 * 60 + 15) {
      const homeTime = formatHHMM(startMin - commuteMin - 45);
      return {
        mode: 'canteen',
        deadline,
        backup: 'home-before',
        reason: `Успеешь в столовую в перерыв до ${deadline} (закрывается в ${places.canteen.closes}) или плотно пообедай дома до выхода (~${homeTime}).`,
      };
    }
    return {
      mode: 'canteen',
      deadline,
      backup: preferStoreMode,
      reason: `Обед в столовой в перерыв или сразу после пар — успей до ${deadline} (закрывается в ${places.canteen.closes}).`,
    };
  }

  // Midday/afternoon classes without canteen
  if (startMin >= 12 * 60 + 15) {
    const leaveTime = formatHHMM(startMin - commuteMin - 10);
    return {
      mode: 'home-before',
      backup: preferStoreMode,
      reason: `Столовой в это время нет — пообедай дома перед выходом (${leaveTime}) и захвати перекус на пары.`,
    };
  }

  return {
    mode: preferStoreMode,
    backup: preferStoreMode === 'pyaterochka' ? 'lunchbox' : 'pyaterochka',
    reason:
      preferStoreMode === 'pyaterochka'
        ? 'Столовая недоступна — возьми готовый набор в Пятёрочке у колледжа или ланч-бокс из дома.'
        : 'Возьми ланч-бокс из дома или готовый белковый набор в магазине рядом.',
  };
}

export function planDay({
  dateISO = '2026-01-01',
  profile = null,
  routine = null,
  places = null,
  schedule = null,
  tomorrowSchedule = null,
  sleepLog = null,
  sleepLogs = null,
  pantryIds = [],
  nowMin = null,
} = {}) {
  const r = routine || {
    bedTime: '01:00',
    wakeTime: '09:00',
    targetBedTime: '00:00',
    targetWakeTime: '08:00',
    commuteMin: 30,
    walkToStopMin: 7,
    dayBoundaryHour: 5,
  };
  const p = places || {
    collegeStores: [],
    homeStores: [],
    canteen: { enabled: false, closes: '15:00', priceMin: 150, priceMax: 250 },
  };
  const boundaryHour = Number.isFinite(Number(r.dayBoundaryHour)) ? Number(r.dayBoundaryHour) : 5;
  const commuteMin = Number.isFinite(Number(r.commuteMin)) ? Number(r.commuteMin) : 30;
  const walkToStopMin = Number.isFinite(Number(r.walkToStopMin)) ? Number(r.walkToStopMin) : 7;
  const commuteWalkSteps = walkToStopMin * 2 * 100;

  const warnings = [];
  const rawEvents = [];

  const wakeStr = sleepLog?.wake || r.wakeTime || '09:00';
  const wakeExt = toExtendedMin(parseTimeMin(wakeStr, 540), boundaryHour);

  if (sleepLog?.bed && sleepLog?.wake) {
    const sleptH = sleepDurationHours(sleepLog.bed, sleepLog.wake);
    if (sleptH < 6.5) {
      warnings.push(
        `Сон прошлой ночью — около ${sleptH} ч. При недосыпе к вечеру сильнее тянет на сладкое и быстрые углеводы: добавь белок в обед и ужин и не голодай днём.`,
      );
    }
  }

  const hasPantry = Array.isArray(pantryIds) && pantryIds.length >= 3;
  const primaryHomeStore = Array.isArray(p.homeStores) && p.homeStores.length > 0 ? p.homeStores[0] : null;
  const homeStoreName = primaryHomeStore ? storeLabel(primaryHomeStore) : 'магазин у дома';

  // Compute evening bed target via sleepPlan
  const logsForPlan = Array.isArray(sleepLogs)
    ? sleepLogs
    : sleepLog
      ? [{ date: dateISO, bed: sleepLog.bed, wake: sleepLog.wake }]
      : [];
  const sp = sleepPlan(r, logsForPlan, tomorrowSchedule, dateISO);
  const bedTargetExt = toExtendedMin(parseTimeMin(sp.tonightTarget, 0), boundaryHour);

  function pushEvent(extMin, ev) {
    const { time, dayOffset } = fromExtendedMin(extMin);
    const out = {
      id: `${dateISO}:${ev.type}:${ev.idSuffix || rawEvents.length}`,
      time,
      dayOffset,
      type: ev.type,
      title: ev.title,
      text: ev.text,
      _extMin: Math.round(extMin),
    };
    if (ev.endTime) out.endTime = ev.endTime;
    if (ev.place) out.place = ev.place;
    if (ev.mealKey) out.mealKey = ev.mealKey;
    if (ev.urgent) out.urgent = true;
    rawEvents.push(out);
  }

  const isCollege = schedule?.type === 'college' && Boolean(schedule.start) && Boolean(schedule.end);
  const kind = isCollege ? 'college' : schedule?.type === 'off' ? 'off' : 'unknown';

  const baseStepGoal = Math.min(10000, Math.max((Number(profile?.baselineSteps) || 0) + 500, 4500));

  if (isCollege) {
    const startExt = toExtendedMin(parseTimeMin(schedule.start, 510), boundaryHour);
    const endExt = toExtendedMin(parseTimeMin(schedule.end, 840), boundaryHour);
    const leaveExt = startExt - commuteMin - 10;
    const homeExt = endExt + commuteMin;

    pushEvent(wakeExt, {
      type: 'wake',
      idSuffix: 'wake',
      title: 'Подъём',
      text: 'Стакан воды после сна помогает проснуться и спокойнее начать день.',
    });

    const gapBeforeLeave = leaveExt - wakeExt;
    let breakfastExt;
    if (gapBeforeLeave < 30) {
      breakfastExt = Math.max(wakeExt + 5, leaveExt - 10);
      pushEvent(breakfastExt, {
        type: 'breakfast',
        idSuffix: 'breakfast',
        mealKey: 'breakfast',
        urgent: true,
        title: 'Быстрый завтрак с собой',
        text: 'До выхода меньше 30 минут: возьми кефир, банан, пару яиц или один бутерброд, чтобы не ехать натощак.',
      });
    } else {
      breakfastExt = Math.min(wakeExt + 25, leaveExt - 25);
      pushEvent(breakfastExt, {
        type: 'breakfast',
        idSuffix: 'breakfast',
        mealKey: 'breakfast',
        place: 'home',
        title: 'Завтрак дома',
        text: 'Лёгкий белковый завтрак (яйца, творог, сыр или бутерброд) снизит вечерний голод.',
      });
    }

    const strat = lunchStrategy(schedule, r, p);

    if (strat.mode === 'home-before') {
      const lunchExt = Math.max(breakfastExt + 120, leaveExt - 50);
      const actualLunchExt = Math.min(lunchExt, leaveExt - 20);
      pushEvent(actualLunchExt, {
        type: 'lunch',
        idSuffix: 'lunch',
        mealKey: 'lunch',
        place: 'home',
        title: 'Плотный обед дома перед выходом',
        text: strat.reason,
      });

      if (endExt - startExt >= 240) {
        const snackExt = startExt + Math.round((endExt - startExt) / 2);
        pushEvent(snackExt, {
          type: 'snack',
          idSuffix: 'snack',
          place: strat.backup || 'pyaterochka',
          title: 'Перекус в перерыв',
          text: 'Пары длинные: возьми перекус из дома или зайди в Пятёрочку (йогурт без сахара, творог, банан).',
        });
      }
    } else if (strat.mode === 'canteen') {
      const deadlineExt = toExtendedMin(parseTimeMin(strat.deadline || '14:40', 880), boundaryHour);
      let lunchExt;
      if (endExt <= deadlineExt - 15) {
        lunchExt = endExt + 5;
      } else {
        lunchExt = Math.min(Math.max(startExt + 60, 12 * 60 + 30), deadlineExt - 15);
      }
      pushEvent(lunchExt, {
        type: 'lunch',
        idSuffix: 'lunch',
        mealKey: 'lunch',
        place: 'canteen',
        urgent: true,
        title: `Обед в столовой — успей до ${strat.deadline}`,
        text: strat.reason,
      });
    } else if (strat.mode === 'pyaterochka' || strat.mode === 'lunchbox') {
      const lunchExt = Math.min(Math.max(startExt + 90, 12 * 60 + 30), endExt - 20);
      pushEvent(lunchExt, {
        type: 'lunch',
        idSuffix: 'lunch',
        mealKey: 'lunch',
        place: strat.mode,
        title: strat.mode === 'pyaterochka' ? 'Обед из Пятёрочки' : 'Обед (ланч-бокс)',
        text: strat.reason,
      });
    } else {
      pushEvent(homeExt + 15, {
        type: 'lunch',
        idSuffix: 'lunch',
        mealKey: 'lunch',
        place: 'home',
        title: 'Обед дома',
        text: strat.reason,
      });
    }

    pushEvent(leaveExt, {
      type: 'leave',
      idSuffix: 'leave',
      title: 'Выход на учёбу',
      text: `Дорога ~${commuteMin} мин, из них ${walkToStopMin} мин пешком до остановки (~${commuteWalkSteps} шагов за день туда-обратно).`,
    });

    pushEvent(startExt, {
      type: 'classes',
      idSuffix: 'classes',
      endTime: schedule.end,
      title: 'Пары',
      text: `Занятия с ${schedule.start} до ${schedule.end}. Держи под рукой бутылку воды.`,
    });

    const stepHint =
      commuteWalkSteps + 1500 < baseStepGoal
        ? `До цели шагов (${baseStepGoal}) далеко — если есть силы, выйди на одну остановку раньше (+600–800 шагов).`
        : `Пешком до остановки уже даст ~${commuteWalkSteps} шагов.`;

    pushEvent(homeExt, {
      type: 'home',
      idSuffix: 'home',
      title: 'Возвращение домой',
      text: stepHint,
    });

    if (!hasPantry && primaryHomeStore) {
      pushEvent(homeExt - 10, {
        type: 'shop',
        idSuffix: 'shop',
        place: primaryHomeStore,
        title: `Зайти в «${homeStoreName}» по дороге домой`,
        text: 'Если дома ничего не приготовлено, захвати простую корзину на 100–200 ₽: ужин на сегодня и завтрак на завтра.',
      });
    }

    const dinnerExt = Math.max(homeExt + 30, strat.mode === 'home' ? homeExt + 240 : homeExt + 30);
    const dinnerText = hasPantry
      ? 'Собери спокойную тарелку дома: ½ овощи, ¼ белок, ¼ гарнир.'
      : `Если дома ничего не приготовлено — открой быстрые блюда в «Еда → Дома» или корзину «${homeStoreName}» по дороге домой.`;

    pushEvent(dinnerExt, {
      type: 'dinner',
      idSuffix: 'dinner',
      mealKey: 'dinner',
      place: 'home',
      title: 'Ужин дома',
      text: dinnerText,
    });

    const kitchenClosedExt = Math.max(dinnerExt + 120, bedTargetExt - 150);
    pushEvent(kitchenClosedExt, {
      type: 'kitchenClosed',
      idSuffix: 'kitchenClosed',
      title: 'Кухня закрыта',
      text: 'После этого времени — только вода или тёплый чай. Если голод сильный, открой «Хочу есть».',
    });

    const sleepEventExt = Math.max(bedTargetExt, kitchenClosedExt + 30);
    pushEvent(sleepEventExt, {
      type: 'sleep',
      idSuffix: 'sleep',
      title: 'Отбой',
      text: sp.message,
    });
  } else {
    // Off day or unknown schedule: anchor completely to wake time
    if (kind === 'unknown') {
      warnings.push('На сегодня не указано расписание пар — показан базовый план от времени подъёма.');
    }

    pushEvent(wakeExt, {
      type: 'wake',
      idSuffix: 'wake',
      title: 'Подъём',
      text: 'Стакан воды и спокойный старт дня без спешки.',
    });

    const breakfastExt = wakeExt + 30;
    pushEvent(breakfastExt, {
      type: 'breakfast',
      idSuffix: 'breakfast',
      mealKey: 'breakfast',
      place: 'home',
      title: 'Завтрак',
      text: 'Через 30 минут после подъёма: белок и простой углевод для ровной энергии.',
    });

    // Daylight walk (e.g., walk to home store and back)
    const walkExt = Math.min(Math.max(wakeExt + 150, 11 * 60), 17 * 60);
    pushEvent(walkExt, {
      type: 'walk',
      idSuffix: 'walk',
      place: primaryHomeStore || 'home',
      title: `Прогулка до «${homeStoreName}» и обратно`,
      text: 'Пройдись в светлое время в спокойном темпе — закроешь дневную норму шагов и заодно возьмёшь продукты.',
    });

    const lunchExt = wakeExt + 270; // +4.5h
    pushEvent(lunchExt, {
      type: 'lunch',
      idSuffix: 'lunch',
      mealKey: 'lunch',
      place: 'home',
      title: 'Обед дома',
      text: hasPantry
        ? 'Полноценная тарелка дома: половина овощи, четверть белок, четверть гарнир.'
        : 'Если дома ничего не приготовлено — посмотри быстрые блюда за 5–15 минут в разделе «Еда».',
    });

    const dinnerExt = Math.min(wakeExt + 540, 23 * 60 + 30); // +9h, cap 23:30
    pushEvent(dinnerExt, {
      type: 'dinner',
      idSuffix: 'dinner',
      mealKey: 'dinner',
      place: 'home',
      title: 'Ужин дома',
      text: hasPantry
        ? 'Спокойный ужин за столом без экрана, чтобы заметить сытость.'
        : `Если кастрюли пустые — приготовь быстрый ужин из базовых продуктов или зайди в «${homeStoreName}».`,
    });

    const kitchenClosedExt = Math.max(dinnerExt + 120, bedTargetExt - 150);
    pushEvent(kitchenClosedExt, {
      type: 'kitchenClosed',
      idSuffix: 'kitchenClosed',
      title: 'Кухня закрыта',
      text: 'Дальше — вода или чай. Если накатит ночной голод, используй кнопку «Хочу есть».',
    });

    const sleepEventExt = Math.max(bedTargetExt, kitchenClosedExt + 30);
    pushEvent(sleepEventExt, {
      type: 'sleep',
      idSuffix: 'sleep',
      title: 'Отбой',
      text: sp.message,
    });
  }

  rawEvents.sort((a, b) => a._extMin - b._extMin);

  const events = rawEvents.map(({ _extMin, ...clean }) => clean);

  return {
    dateISO,
    kind,
    events,
    warnings,
  };
}

export function fallbackMeals(pantryIds = []) {
  const available = new Set(Array.isArray(pantryIds) ? pantryIds : []);
  return FALLBACK_MEALS.map((meal) => {
    const foodIds = Array.isArray(meal.foodIds) ? meal.foodIds : [];
    const matchedCount = foodIds.filter((id) => available.has(id)).length;
    const missingCount = Math.max(0, foodIds.length - matchedCount);
    return {
      ...meal,
      matchedCount,
      missingCount,
      readyNow: foodIds.length > 0 && missingCount === 0,
    };
  }).sort((a, b) => {
    if (b.readyNow !== a.readyNow) return Number(b.readyNow) - Number(a.readyNow);
    const ratioA = a.foodIds.length ? a.matchedCount / a.foodIds.length : 0;
    const ratioB = b.foodIds.length ? b.matchedCount / b.foodIds.length : 0;
    if (ratioB !== ratioA) return ratioB - ratioA;
    return a.timeMin - b.timeMin;
  });
}

export function shopOnWayHome(budgetRub = 200, storeIds = []) {
  const budget = Math.max(0, Number(budgetRub) || 0);
  const preferred = new Set(Array.isArray(storeIds) && storeIds.length > 0 ? storeIds : ['abrikos']);

  const wayHomePool = LUNCHES.filter((item) => {
    if (item.totalRub <= 0 || item.totalRub > budget) return false;
    if (item.wayHome) {
      return preferred.has(item.store) || item.store === 'any' || item.store === 'abrikos';
    }
    return preferred.has(item.store);
  });

  return [...wayHomePool]
    .sort((a, b) => {
      const aPref = preferred.has(a.store) ? 2 : a.store === 'any' ? 1 : 0;
      const bPref = preferred.has(b.store) ? 2 : b.store === 'any' ? 1 : 0;
      if (bPref !== aPref) return bPref - aPref;
      if (Boolean(b.wayHome) !== Boolean(a.wayHome)) return Number(Boolean(b.wayHome)) - Number(Boolean(a.wayHome));
      if (b.satiety !== a.satiety) return b.satiety - a.satiety;
      return a.totalRub - b.totalRub;
    })
    .slice(0, 6);
}

export function weekBudget(spends, weeklyRub = 2100, todayISO = '2026-01-01', weekSchedule = []) {
  const budget = Math.max(0, Math.round(Number(weeklyRub) || 0));
  const list = Array.isArray(spends) ? spends : [];
  const spent = list.reduce((sum, s) => sum + Math.max(0, Math.round(Number(s?.rub) || 0)), 0);
  const left = budget - spent;

  const today = extractDateISO(todayISO) || '2026-01-01';
  const week = Array.isArray(weekSchedule) ? weekSchedule : [];

  const remainingDays = week.filter((d) => d && extractDateISO(d.date) && d.date >= today);
  const collegeDaysLeft = remainingDays.filter((d) => d.type === 'college').length;

  let divisor = collegeDaysLeft;
  if (divisor === 0) {
    divisor = remainingDays.length > 0 ? remainingDays.length : 1;
  }
  const perDayLeft = left > 0 ? Math.floor(left / divisor) : 0;

  return {
    spent,
    left,
    perDayLeft,
    collegeDaysLeft,
  };
}
