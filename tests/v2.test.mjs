import test from 'node:test';
import assert from 'node:assert/strict';

function createMockLocalStorage() {
  const map = new Map();
  return {
    getItem(k) {
      return map.has(k) ? map.get(k) : null;
    },
    setItem(k, v) {
      map.set(k, String(v));
    },
    removeItem(k) {
      map.delete(k);
    },
    keys() {
      return Array.from(map.keys());
    },
  };
}

globalThis.localStorage = createMockLocalStorage();

const store = await import('../js/core/store.js');
const engine = await import('../js/core/engine.js');
const reminders = await import('../js/core/reminders.js');
const { LUNCHES } = await import('../js/data/lunches.js');
const { CANTEEN_GUIDE } = await import('../js/data/canteen.js');
const { FALLBACK_MEALS } = await import('../js/data/fallbacks.js');

test.beforeEach(() => {
  globalThis.localStorage = createMockLocalStorage();
});

test('Scenario 5: dayBoundaryHour=5 treats 02:00 as yesterday and 05:00 as today', () => {
  assert.equal(store.todayISO(new Date(2026, 2, 10, 2, 0, 0)), '2026-03-09');
  assert.equal(store.todayISO(new Date(2026, 2, 10, 4, 59, 0)), '2026-03-09');
  assert.equal(store.todayISO(new Date(2026, 2, 10, 5, 0, 0)), '2026-03-10');
  assert.equal(store.dayISO(new Date(2026, 2, 10, 3, 30, 0), 3), '2026-03-10');
});

test('v2 store API: routine, places, week schedule, copyWeek, sleepLogs, spends, and v1->v2 migration', () => {
  assert.equal(store.STORES.pyaterochka, 'Пятёрочка');
  assert.equal(store.STORES.abrikos, 'Абрикос');

  const r = store.saveRoutine({ bedTime: '03:00', wakeTime: '09:30', commuteMin: 30, walkToStopMin: 8 });
  assert.equal(r.bedTime, '03:00');
  assert.equal(r.dayBoundaryHour, 5);

  const p = store.savePlaces({
    collegeStores: ['pyaterochka'],
    homeStores: ['abrikos'],
    canteen: { enabled: true, closes: '15:00', priceMin: 150, priceMax: 250 },
  });
  assert.deepEqual(p.collegeStores, ['pyaterochka']);
  assert.deepEqual(p.homeStores, ['abrikos']);
  assert.equal(p.canteen.enabled, true);

  assert.equal(store.mondayOf('2026-03-08'), '2026-03-02'); // Sunday -> Monday
  store.setSchedule('2026-03-02', { type: 'college', start: '08:30', end: '13:50' });
  store.setSchedule('2026-03-07', { type: 'off' });
  const week1 = store.getWeekSchedule('2026-03-02');
  assert.equal(week1.length, 7);
  assert.equal(week1[0].start, '08:30');
  assert.equal(week1[5].type, 'off');

  const week2 = store.copyWeek('2026-03-02', '2026-03-09');
  assert.equal(week2[0].date, '2026-03-09');
  assert.equal(week2[0].start, '08:30');
  assert.equal(week2[5].type, 'off');

  store.setSleepLog('2026-03-02', { bed: '03:00', wake: '07:20' });
  assert.deepEqual(store.getSleepLog('2026-03-02'), { bed: '03:00', wake: '07:20' });
  assert.equal(store.getSleepLogs().length, 1);

  const sp1 = store.addSpend('2026-03-02', 210, 'Столовая');
  store.addSpend('2026-03-03', 175, 'Абрикос');
  store.addSpend('2026-03-10', 300, 'Пятёрочка');
  assert.equal(store.getSpends('2026-03-02').length, 2);
  store.deleteSpend(sp1.id);
  assert.equal(store.getSpends('2026-03-02').length, 1);

  // Round-trip v2 export/import
  const v2Json = store.exportData();
  store.resetAll();
  assert.equal(store.getSleepLogs().length, 0);
  store.importData(v2Json);
  assert.equal(store.getRoutine().bedTime, '03:00');
  assert.equal(store.getPlaces().canteen.enabled, true);
  assert.equal(store.getSchedule('2026-03-02').start, '08:30');
  assert.equal(store.getSleepLogs().length, 1);
  assert.equal(store.getSpends('2026-03-02').length, 1);

  // v1 backup migration (no v2 keys) preserves all v1 data without error
  const v1Backup = JSON.stringify({
    version: 1,
    profile: {
      sex: 'm',
      age: 19,
      heightCm: 175,
      startWeightKg: 90,
      goalWeightKg: 84,
      baselineSteps: 4000,
      dailyBudgetRub: 300,
      createdAt: '2026-01-01',
    },
    weights: [{ date: '2026-01-01', kg: 90 }],
    steps: [{ date: '2026-01-01', steps: 4500 }],
    dayLogs: { '2026-01-01': { breakfast: true, lunch: true, dinner: true, cravingsHandled: 0, checkIn: true } },
    pantry: ['eggs', 'cucumbers'],
    settings: {
      reminders: { breakfast: '08:00', lunch: '13:00', walk: '18:00', evening: '20:30', weigh: '07:30' },
      remindersOn: { breakfast: true, lunch: true, walk: true, evening: true, weigh: false },
    },
  });
  store.importData(v1Backup);
  assert.equal(store.getProfile().startWeightKg, 90);
  assert.equal(store.getWeights().length, 1);
  assert.equal(store.getRoutine().dayBoundaryHour, 5);
});

test('Scenario 1 (Mon): bed 03:00, classes 08:30-13:50 -> sleep deficit, fast breakfast, canteen by 14:40, sleepPlan for Tue', () => {
  const routine = { bedTime: '03:00', wakeTime: '09:00', targetBedTime: '00:00', targetWakeTime: '08:00', commuteMin: 30, walkToStopMin: 7, dayBoundaryHour: 5 };
  const places = { collegeStores: ['pyaterochka'], homeStores: ['abrikos'], canteen: { enabled: true, closes: '15:00', priceMin: 150, priceMax: 250 } };
  const monSched = { type: 'college', start: '08:30', end: '13:50' };
  const tueSched = { type: 'college', start: '08:30', end: '13:50' };

  const strat = engine.lunchStrategy(monSched, routine, places);
  assert.equal(strat.mode, 'canteen');
  assert.equal(strat.deadline, '14:40');
  assert.equal(strat.backup, 'pyaterochka');

  const plan = engine.planDay({
    dateISO: '2026-03-02',
    profile: { baselineSteps: 3000 },
    routine,
    places,
    schedule: monSched,
    tomorrowSchedule: tueSched,
    sleepLog: { bed: '03:00', wake: '07:30' },
    pantryIds: ['eggs', 'cucumbers', 'buckwheat'],
  });

  assert.equal(plan.kind, 'college');
  assert.ok(plan.warnings.some((w) => w.includes('недосып')));

  const bf = plan.events.find((e) => e.type === 'breakfast');
  assert.ok(bf && bf.urgent === true);
  assert.match(bf.title, /Быстрый завтрак/);

  const lunch = plan.events.find((e) => e.type === 'lunch');
  assert.ok(lunch && lunch.place === 'canteen');
  assert.ok(lunch.title.includes('14:40'));

  const sp = engine.sleepPlan(routine, [{ date: '2026-03-02', bed: '03:00', wake: '07:30' }], tueSched, '2026-03-02');
  assert.equal(sp.wakeTomorrow, '07:15');
  assert.equal(sp.bedBy, '23:15');
  assert.equal(sp.minBedBy, '00:15');
  // Never demands shifting more than 1 hour from 03:00 -> 02:00
  assert.equal(sp.tonightTarget, '02:00');
  assert.ok(sp.message.includes('00:15'));
});

test('Scenario 2 (Tue): classes 13:00-18:30 -> logical lunch strategy without contradictions', () => {
  const routine = { bedTime: '02:00', wakeTime: '09:30', targetBedTime: '00:00', targetWakeTime: '08:00', commuteMin: 30, walkToStopMin: 7, dayBoundaryHour: 5 };
  const placesCanteen = { collegeStores: ['pyaterochka'], homeStores: ['abrikos'], canteen: { enabled: true, closes: '15:00', priceMin: 150, priceMax: 250 } };
  const placesNoCanteen = { collegeStores: ['pyaterochka'], homeStores: ['abrikos'], canteen: { enabled: false, closes: '15:00', priceMin: 150, priceMax: 250 } };
  const tueSched = { type: 'college', start: '13:00', end: '18:30' };

  const s1 = engine.lunchStrategy(tueSched, routine, placesCanteen);
  assert.equal(s1.mode, 'canteen');
  assert.equal(s1.deadline, '14:40');
  assert.equal(s1.backup, 'home-before');

  const s2 = engine.lunchStrategy(tueSched, routine, placesNoCanteen);
  assert.equal(s2.mode, 'home-before');

  const plan = engine.planDay({
    dateISO: '2026-03-03',
    routine,
    places: placesCanteen,
    schedule: tueSched,
    sleepLog: { bed: '01:30', wake: '09:30' },
    pantryIds: ['chicken', 'rice', 'cucumbers'],
  });
  const lunch = plan.events.find((e) => e.type === 'lunch');
  const dinner = plan.events.find((e) => e.type === 'dinner');
  assert.ok(lunch && dinner);
  assert.ok(lunch.time < dinner.time);
});

test('Scenario 3 (Wed): classes 15:30-20:00 -> home-before + snack, dinner after 20:30, shifted kitchenClosed', () => {
  const routine = { bedTime: '01:30', wakeTime: '09:30', targetBedTime: '00:00', targetWakeTime: '08:00', commuteMin: 30, walkToStopMin: 7, dayBoundaryHour: 5 };
  const places = { collegeStores: ['pyaterochka'], homeStores: ['abrikos'], canteen: { enabled: true, closes: '15:00', priceMin: 150, priceMax: 250 } };
  const wedSched = { type: 'college', start: '15:30', end: '20:00' };

  const strat = engine.lunchStrategy(wedSched, routine, places);
  assert.equal(strat.mode, 'home-before');
  assert.equal(strat.backup, 'pyaterochka');

  const plan = engine.planDay({
    dateISO: '2026-03-04',
    routine,
    places,
    schedule: wedSched,
    sleepLog: { bed: '01:30', wake: '09:30' },
    pantryIds: ['eggs', 'pasta', 'cucumbers'],
  });

  const lunch = plan.events.find((e) => e.type === 'lunch');
  const leave = plan.events.find((e) => e.type === 'leave');
  const snack = plan.events.find((e) => e.type === 'snack');
  const dinner = plan.events.find((e) => e.type === 'dinner');
  const kitchenClosed = plan.events.find((e) => e.type === 'kitchenClosed');

  assert.ok(lunch && leave && lunch.time < leave.time);
  assert.ok(snack, 'Should include snack for 4.5h evening classes');
  assert.ok(dinner && dinner.time >= '20:30');
  assert.ok(kitchenClosed && (kitchenClosed.dayOffset === 1 || kitchenClosed.time >= '23:00'));
});

test('Scenario 4 (Sat): off day, wake 12:00 -> anchored to wake, walk to home store', () => {
  const routine = { bedTime: '02:00', wakeTime: '10:00', targetBedTime: '00:00', targetWakeTime: '08:00', commuteMin: 30, walkToStopMin: 7, dayBoundaryHour: 5 };
  const places = { collegeStores: ['pyaterochka'], homeStores: ['abrikos'], canteen: { enabled: true, closes: '15:00', priceMin: 150, priceMax: 250 } };

  const plan = engine.planDay({
    dateISO: '2026-03-07',
    routine,
    places,
    schedule: { type: 'off' },
    sleepLog: { bed: '02:30', wake: '12:00' },
    pantryIds: [],
  });

  assert.equal(plan.kind, 'off');
  const wake = plan.events.find((e) => e.type === 'wake');
  const bf = plan.events.find((e) => e.type === 'breakfast');
  const walk = plan.events.find((e) => e.type === 'walk');
  assert.equal(wake.time, '12:00');
  assert.equal(bf.time, '12:30');
  assert.ok(walk && walk.title.includes('Абрикос'));
});

test('Scenario 6: fallbackMeals & shopOnWayHome (Abrikos) & data v2 requirements', () => {
  assert.ok(FALLBACK_MEALS.length >= 10);
  assert.ok(CANTEEN_GUIDE.good.length >= 3 && CANTEEN_GUIDE.avoid.length >= 3 && CANTEEN_GUIDE.combos.length >= 3);

  const p5 = LUNCHES.filter((l) => l.store === 'pyaterochka');
  const ab = LUNCHES.filter((l) => l.store === 'abrikos');
  assert.ok(p5.length >= 10, `Expected >=10 pyaterochka, got ${p5.length}`);
  assert.ok(ab.length >= 8, `Expected >=8 abrikos, got ${ab.length}`);

  const fb = engine.fallbackMeals(['eggs', 'cucumbers', 'rye_bread']);
  assert.ok(fb.length >= 10);
  assert.equal(fb[0].readyNow, true);

  const baskets = engine.shopOnWayHome(200, ['abrikos']);
  assert.ok(baskets.length >= 4);
  assert.ok(baskets.every((b) => b.totalRub <= 200));
  assert.equal(baskets[0].store, 'abrikos');
});

test('weekBudget and buildWeekIcs produce valid results', () => {
  const week = [
    { date: '2026-03-02', type: 'college', start: '08:30', end: '13:50' },
    { date: '2026-03-03', type: 'college', start: '13:00', end: '18:30' },
    { date: '2026-03-04', type: 'college', start: '15:30', end: '20:00' },
    { date: '2026-03-05', type: 'off' },
    { date: '2026-03-06', type: 'college', start: '09:00', end: '14:00' },
    { date: '2026-03-07', type: 'off' },
    { date: '2026-03-08', type: 'off' },
  ];
  const wb = engine.weekBudget([{ rub: 200 }, { rub: 300 }], 2100, '2026-03-03', week);
  assert.equal(wb.spent, 500);
  assert.equal(wb.left, 1600);
  assert.equal(wb.collegeDaysLeft, 3);
  assert.equal(wb.perDayLeft, 533);

  const p1 = engine.planDay({
    dateISO: '2026-03-02',
    routine: { bedTime: '02:00', wakeTime: '09:00', targetBedTime: '00:00', targetWakeTime: '08:00', commuteMin: 30, walkToStopMin: 7, dayBoundaryHour: 5 },
    places: { collegeStores: ['pyaterochka'], homeStores: ['abrikos'], canteen: { enabled: true, closes: '15:00', priceMin: 150, priceMax: 250 } },
    schedule: week[0],
    tomorrowSchedule: week[1],
    sleepLog: { bed: '02:00', wake: '07:30' },
  });

  const ics = reminders.buildWeekIcs([p1]);
  assert.ok(ics.startsWith('BEGIN:VCALENDAR\r\n'));
  assert.ok(ics.endsWith('END:VCALENDAR\r\n'));
  assert.equal(ics.includes('RRULE:'), false, 'Week ICS must contain one-time events');
  assert.ok(ics.includes('UID:kurs-week-2026-03-02-lunch@kurs.local\r\n'));
  assert.ok(ics.includes('14:40'));
  // Post-midnight sleep event on dayOffset=1 moves to 20260303
  assert.ok(ics.includes('DTSTART:20260303T'));

  const url = reminders.weekIcsDataUrl([p1]);
  assert.ok(url.startsWith('data:text/calendar;charset=utf-8,'));
});

test('sleepPlan averages bedtimes across midnight, shifts softly by 15 min per 3 met days, and cravingPlan supports night mode', () => {
  const routine = { bedTime: '02:00', wakeTime: '10:00', targetBedTime: '00:00', targetWakeTime: '08:00', commuteMin: 30, walkToStopMin: 7, dayBoundaryHour: 5 };
  const logs = [
    { date: '2026-03-01', bed: '23:30', wake: '08:00' },
    { date: '2026-03-02', bed: '02:30', wake: '10:00' },
  ];
  const sp = engine.sleepPlan(routine, logs, { type: 'off' }, '2026-03-02');
  assert.equal(sp.avgBed, '01:00', '23:30 and 02:30 should average to 01:00');

  const logs3 = [
    { date: '2026-03-01', bed: '02:00', wake: '10:00' },
    { date: '2026-03-02', bed: '02:00', wake: '10:00' },
    { date: '2026-03-03', bed: '02:00', wake: '10:00' },
  ];
  const spShift = engine.sleepPlan(routine, logs3, { type: 'off' }, '2026-03-03');
  assert.equal(spShift.tonightTarget, '01:45', '3 met days should shift target earlier by 15 min');

  const nightCraving = engine.cravingPlan(2, ['kefir', 'cucumbers'], 150, {
    afterKitchenClosed: true,
    wakeTomorrow: '07:15',
  });
  assert.ok(nightCraving.steps[0].title.includes('Ночной'));
  assert.ok(nightCraving.steps[0].text.includes('07:15'));
});

test('sleepPlan does not advise staying up later when tomorrow has late classes (13:00-18:30)', () => {
  const routine = { bedTime: '03:00', wakeTime: '09:00', targetBedTime: '00:00', targetWakeTime: '08:00', commuteMin: 30, walkToStopMin: 7, dayBoundaryHour: 5 };
  const logs = [{ date: '2026-12-07', bed: '03:00', wake: '07:15' }];
  const sp = engine.sleepPlan(routine, logs, { type: 'college', start: '13:00', end: '18:30' }, '2026-12-07');
  assert.equal(sp.tonightTarget, '03:00');
  assert.ok(sp.message.includes('03:00'), `Message should reference tonightTarget 03:00, got: ${sp.message}`);
  assert.equal(sp.message.includes('03:45'), false, `Message must not suggest later bedtime 03:45: ${sp.message}`);
  assert.equal(sp.message.includes('04:45'), false, `Message must not suggest later minBedBy 04:45: ${sp.message}`);
});


