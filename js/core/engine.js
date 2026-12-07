import { FOODS, FOOD_BY_ID } from '../data/foods.js';
import { LUNCHES } from '../data/lunches.js';
import { CRAVINGS } from '../data/cravings.js';
import { TIPS } from '../data/tips.js';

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
    const stem = unit === 'ломтик' ? 'ломтик' : 'куск';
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

  // Must move toward goal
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

  // Handle sauces first (replace heavy mayo with smetana 1 tbsp or ketchup)
  const sauces = pantryFoods.filter((f) => f.category === 'sauce');
  let reservedSauceKcal = 0;
  let sauceToAdd = null;

  if (sauces.some((s) => s.id === 'mayo')) {
    const lightInPantry = sauces.find((s) => s.id === 'ketchup' || s.id === 'mustard') || pantryFoods.find((f) => f.id === 'smetana');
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

  // Breakfast preference when breakfast foods exist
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

  // Lunch / Dinner logic
  const hasSeparatePlate = proteins.length > 0 && (carbs.length > 0 || breads.length > 0);

  // Ready meal path (soups, pelmeni, plov, etc.) when no full protein+carb plate or ready dish is primary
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

    // Check protein density if dish is soup/vareniki and dairy protein exists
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

  // Classic Plate: ½ veg, ¼ protein, ¼ carb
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

  // ¼ Protein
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
    // Fallback: pick highest proteinPer100 available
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
  const { needsMicrowave, dateISO = '2026-01-01' } = options || {};
  const seedBase = extractDateISO(dateISO) || '2026-01-01';

  const eligible = LUNCHES.filter((lunch) => {
    if (lunch.totalRub > budget) return false;
    if (needsMicrowave === false && lunch.needsMicrowave) return false;
    return true;
  });

  // Deterministic rotation by date within satiety tiers, keeping satiety descending
  const ranked = [...eligible].sort((a, b) => {
    if (b.satiety !== a.satiety) return b.satiety - a.satiety;
    const ha = hashString(`${seedBase}:${a.id}`);
    const hb = hashString(`${seedBase}:${b.id}`);
    if (ha !== hb) return ha - hb;
    return a.totalRub - b.totalRub;
  });

  return ranked.slice(0, 5);
}

export function cravingPlan(hour = 20, pantryIds = [], kcalLeft = 250) {
  const h = Number.isFinite(Number(hour)) ? Number(hour) : 20;
  const isEvening = h >= 18 || h < 5;
  const available = new Set(Array.isArray(pantryIds) ? pantryIds : []);
  const budget = Number.isFinite(Number(kcalLeft)) ? Number(kcalLeft) : 250;

  const steps = CRAVINGS.steps.map((step) => {
    const out = {
      title: step.title,
      text: isEvening && step.eveningText ? step.eveningText : step.text,
    };
    if (typeof step.timerSec === 'number') {
      out.timerSec = step.timerSec;
    }
    return out;
  });

  const sortedSnacks = [...CRAVINGS.snackOptions].sort((a, b) => {
    const aInPantry = a.foodId && available.has(a.foodId) ? 1 : 0;
    const bInPantry = b.foodId && available.has(b.foodId) ? 1 : 0;
    if (bInPantry !== aInPantry) return bInPantry - aInPantry;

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
