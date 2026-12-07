import test from 'node:test';
import assert from 'node:assert/strict';

import {
  calcTargets,
  mealBudgets,
  weightTrend,
  weeklyRate,
  projection,
  stepGoal,
  streak,
  buildPlate,
  suggestLunches,
  cravingPlan,
  dailyTip,
} from '../js/core/engine.js';
import { TIPS } from '../js/data/tips.js';

test('calcTargets matches spec reference profile and calorie floors', () => {
  const t = calcTargets({
    sex: 'm',
    age: 18,
    heightCm: 168,
    startWeightKg: 105,
    goalWeightKg: 98,
  });

  assert.ok(t.kcalTarget >= 2000 && t.kcalTarget <= 2200, `Expected ~2100, got ${t.kcalTarget}`);
  assert.ok(t.kcalTarget >= 1800);
  assert.equal(t.proteinG, Math.round(98 * 1.2));
  assert.ok(t.bmi > 36 && t.bmi < 38);
  assert.equal(t.weeklyLossKg[0], Math.round(105 * 0.005 * 100) / 100);
  assert.equal(t.weeklyLossKg[1], Math.round(105 * 0.01 * 100) / 100);

  const smallMale = calcTargets({
    sex: 'm',
    age: 22,
    heightCm: 165,
    startWeightKg: 58,
    goalWeightKg: 56,
  });
  assert.equal(smallMale.kcalTarget, 1800);

  const smallFemale = calcTargets({
    sex: 'f',
    age: 20,
    heightCm: 158,
    startWeightKg: 54,
    goalWeightKg: 51,
  });
  assert.equal(smallFemale.kcalTarget, 1500);
});

test('mealBudgets splits kcalTarget into 20/35/35/10', () => {
  assert.deepEqual(mealBudgets(2000), {
    breakfast: 400,
    lunch: 700,
    dinner: 700,
    snack: 200,
  });
});

test('weightTrend computes EMA alpha 0.1 and weeklyRate/projection work', () => {
  const weights = [];
  for (let i = 0; i < 15; i++) {
    const day = String(i + 1).padStart(2, '0');
    weights.push({ date: `2026-01-${day}`, kg: 100 - i * 0.15 });
  }
  const trended = weightTrend(weights);
  assert.equal(trended.length, 15);
  assert.equal(trended[0].trend, 100);
  assert.equal(trended[1].trend, 99.99);

  const rate = weeklyRate(weights);
  assert.ok(rate !== null && rate < 0);

  const eta = projection(weights, 95);
  assert.match(eta, /^\d{4}-\d{2}-\d{2}$/);
  assert.ok(eta > '2026-01-15');

  assert.equal(weeklyRate([{ date: '2026-01-01', kg: 100 }]), null);
  assert.equal(projection([{ date: '2026-01-01', kg: 100 }], 95), null);
});

test('stepGoal progresses +500 after >=4/7 days and respects cap and weekendMin', () => {
  const profile = { baselineSteps: 3000, createdAt: '2026-01-05' }; // Monday
  const start = stepGoal(profile, [], '2026-01-05');
  assert.equal(start.goal, 4500);
  assert.equal(start.weekendMin, 3000);
  assert.equal(start.isWeekend, false);

  // 4 days meeting 4500 in week 1 (Jan 5 - Jan 11)
  const steps = [
    { date: '2026-01-05', steps: 4600 },
    { date: '2026-01-06', steps: 4500 },
    { date: '2026-01-07', steps: 5000 },
    { date: '2026-01-08', steps: 4700 },
    { date: '2026-01-09', steps: 2000 },
  ];
  const week2Sat = stepGoal(profile, steps, '2026-01-17'); // Saturday
  assert.equal(week2Sat.goal, 5000);
  assert.equal(week2Sat.weekendMin, 3000);
  assert.equal(week2Sat.isWeekend, true);

  // Cap at 10000
  const high = stepGoal({ baselineSteps: 12000, createdAt: '2026-01-05' }, [], '2026-01-05');
  assert.equal(high.goal, 10000);
  assert.equal(high.weekendMin, 6000);
});

test('streak implements never-miss-twice rule', () => {
  const logs = {
    '2026-01-01': { checkIn: true },
    '2026-01-02': { checkIn: false }, // single skip -> does not break
    '2026-01-03': { checkIn: true },
    '2026-01-04': { checkIn: true },
  };
  assert.deepEqual(streak(logs, '2026-01-04'), { current: 3, best: 3 });

  // Not checked in yet today (1 miss so far) -> streak preserved
  assert.deepEqual(streak(logs, '2026-01-05'), { current: 3, best: 3 });

  // Two consecutive misses break current streak, best preserved
  assert.deepEqual(streak(logs, '2026-01-06'), { current: 0, best: 3 });
});

test('buildPlate handles pelmeni + mayo sauce swap and portions in шт', () => {
  const plate1 = buildPlate(['pelmeni', 'mayo'], 'dinner', 550);
  const plate2 = buildPlate(['pelmeni', 'mayo'], 'dinner', 550);
  assert.deepEqual(plate1, plate2); // deterministic

  const pelmeniItem = plate1.items.find((i) => i.foodId === 'pelmeni');
  assert.ok(pelmeniItem, 'pelmeni included');
  assert.match(pelmeniItem.portionText, /шт/);

  assert.equal(
    plate1.items.some((i) => i.foodId === 'mayo'),
    false,
    'mayo should be replaced',
  );
  assert.ok(
    plate1.tips.some((t) => t.toLowerCase().includes('майонез')),
    'tips explain mayo swap',
  );
  assert.ok(plate1.totalKcal > 0);
});

test('buildPlate builds 1/2 veg, 1/4 protein, 1/4 carb and falls back when protein missing', () => {
  const full = buildPlate(['chicken_breast', 'buckwheat', 'cucumbers'], 'lunch', 600);
  assert.equal(full.items.length, 3);
  assert.equal(full.warnings.length, 0);

  const noProtein = buildPlate(['buckwheat', 'cucumbers'], 'lunch', 500);
  assert.ok(noProtein.items.some((i) => i.foodId === 'buckwheat'));
  assert.ok(noProtein.warnings.length > 0);

  const empty = buildPlate([], 'lunch', 500);
  assert.equal(empty.items.length, 0);
  assert.equal(empty.totalKcal, 0);
});

test('suggestLunches respects budget, microwave filter, satiety order, and date rotation', () => {
  const res = suggestLunches(250, { needsMicrowave: true, dateISO: '2026-01-10' });
  assert.ok(res.length > 0 && res.length <= 5);
  for (let i = 0; i < res.length; i++) {
    assert.ok(res[i].totalRub <= 250);
    if (i > 0) {
      assert.ok(res[i - 1].satiety >= res[i].satiety);
    }
  }

  const noMicro = suggestLunches(300, { needsMicrowave: false, dateISO: '2026-01-10' });
  assert.ok(noMicro.length > 0);
  assert.ok(noMicro.every((l) => l.needsMicrowave === false));

  const dayA = suggestLunches(300, { needsMicrowave: true, dateISO: '2026-01-10' }).map((l) => l.id);
  const dayB = suggestLunches(300, { needsMicrowave: true, dateISO: '2026-01-11' }).map((l) => l.id);
  assert.notDeepEqual(dayA, dayB);
});

test('cravingPlan and dailyTip return valid structures', () => {
  const plan = cravingPlan(21, ['cottage_cheese', 'cucumbers'], 200);
  assert.ok(plan.steps.length >= 3);
  assert.ok(plan.steps.some((s) => s.timerSec === 600));
  assert.ok(plan.snackOptions.length >= 3);
  assert.ok(plan.snackOptions[0].name.includes('есть дома'));

  const tip = dailyTip('2026-01-10');
  assert.ok(TIPS.includes(tip));
  assert.equal(dailyTip('2026-01-10'), tip);
});
