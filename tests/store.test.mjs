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

test.beforeEach(() => {
  globalThis.localStorage = createMockLocalStorage();
});

test('todayISO returns local YYYY-MM-DD', () => {
  const iso = store.todayISO(new Date(2026, 2, 5, 23, 55, 0));
  assert.equal(iso, '2026-03-05');
});

test('profile save/get and kurs:v1: prefix', () => {
  assert.equal(store.getProfile(), null);
  let calls = 0;
  const unsub = store.subscribe(() => {
    calls += 1;
  });

  const saved = store.saveProfile({
    sex: 'm',
    age: 18,
    heightCm: 168,
    startWeightKg: 105,
    goalWeightKg: 98,
    baselineSteps: 3500,
    dailyBudgetRub: 300,
    createdAt: '2026-01-10',
  });

  assert.equal(calls, 1);
  assert.equal(saved.sex, 'm');
  assert.deepEqual(store.getProfile(), saved);
  assert.ok(globalThis.localStorage.keys().every((k) => k.startsWith('kurs:v1:')));

  unsub();
  store.saveProfile({ ...saved, dailyBudgetRub: 250 });
  assert.equal(calls, 1);
});

test('weights add, replace same date, sort ascending, delete', () => {
  store.addWeight('2026-01-05', 104.2);
  store.addWeight('2026-01-01', 105.0);
  store.addWeight('2026-01-05', 103.8);

  assert.deepEqual(store.getWeights(), [
    { date: '2026-01-01', kg: 105.0 },
    { date: '2026-01-05', kg: 103.8 },
  ]);

  store.deleteWeight('2026-01-01');
  assert.deepEqual(store.getWeights(), [{ date: '2026-01-05', kg: 103.8 }]);
});

test('steps setSteps replaces and sorts', () => {
  store.setSteps('2026-01-02', 5200);
  store.setSteps('2026-01-01', 4100);
  store.setSteps('2026-01-02', 6100);
  assert.deepEqual(store.getSteps(), [
    { date: '2026-01-01', steps: 4100 },
    { date: '2026-01-02', steps: 6100 },
  ]);
});

test('dayLogs defaults, partial update, and getAllDayLogs', () => {
  assert.deepEqual(store.getDayLog('2026-01-01'), {
    breakfast: false,
    lunch: false,
    dinner: false,
    cravingsHandled: 0,
    checkIn: false,
  });

  store.updateDayLog('2026-01-01', { breakfast: true, cravingsHandled: 2 });
  assert.deepEqual(store.getDayLog('2026-01-01'), {
    breakfast: true,
    lunch: false,
    dinner: false,
    cravingsHandled: 2,
    checkIn: false,
  });

  const all = store.getAllDayLogs();
  assert.equal(all['2026-01-01'].breakfast, true);
});

test('pantry deduplicates and persists', () => {
  store.setPantry(['pelmeni', 'mayo', 'pelmeni', 'cucumbers']);
  assert.deepEqual(store.getPantry(), ['pelmeni', 'mayo', 'cucumbers']);
});

test('settings defaults and merge', () => {
  const def = store.getSettings();
  assert.equal(def.reminders.breakfast, '08:00');
  assert.equal(typeof def.remindersOn.breakfast, 'boolean');

  store.saveSettings({
    reminders: { ...def.reminders, lunch: '13:30' },
    remindersOn: { ...def.remindersOn, weigh: true },
  });
  const next = store.getSettings();
  assert.equal(next.reminders.lunch, '13:30');
  assert.equal(next.remindersOn.weigh, true);
});

test('exportData, importData validation, and resetAll', () => {
  store.saveProfile({
    sex: 'f',
    age: 19,
    heightCm: 165,
    startWeightKg: 72,
    goalWeightKg: 67,
    baselineSteps: 4000,
    dailyBudgetRub: 250,
    createdAt: '2026-01-01',
  });
  store.addWeight('2026-01-01', 72);
  store.setPantry(['eggs', 'cucumbers']);

  const json = store.exportData();

  assert.throws(() => store.importData('not json'));
  assert.throws(() => store.importData(JSON.stringify({ version: 99 })));
  assert.throws(() => store.importData(JSON.stringify({ version: 1, weights: 'bad' })));

  // Existing data untouched after failed import
  assert.equal(store.getProfile().age, 19);

  store.resetAll();
  assert.equal(store.getProfile(), null);
  assert.deepEqual(store.getWeights(), []);
  assert.deepEqual(store.getPantry(), []);

  store.importData(json);
  assert.equal(store.getProfile().age, 19);
  assert.deepEqual(store.getWeights(), [{ date: '2026-01-01', kg: 72 }]);
  assert.deepEqual(store.getPantry(), ['eggs', 'cucumbers']);
});
