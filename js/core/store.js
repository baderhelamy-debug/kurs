const PREFIX = 'kurs:v1:';

const KEYS = {
  profile: `${PREFIX}profile`,
  weights: `${PREFIX}weights`,
  steps: `${PREFIX}steps`,
  dayLogs: `${PREFIX}dayLogs`,
  pantry: `${PREFIX}pantry`,
  settings: `${PREFIX}settings`,
};

const DEFAULT_DAY_LOG = {
  breakfast: false,
  lunch: false,
  dinner: false,
  cravingsHandled: 0,
  checkIn: false,
};

const DEFAULT_SETTINGS = {
  reminders: {
    breakfast: '08:00',
    lunch: '13:00',
    walk: '18:00',
    evening: '20:30',
    weigh: '07:30',
  },
  remindersOn: {
    breakfast: true,
    lunch: true,
    walk: true,
    evening: true,
    weigh: false,
  },
};

const memoryFallback = new Map();
const listeners = new Set();

function getStorage() {
  if (typeof globalThis !== 'undefined' && globalThis.localStorage) {
    return globalThis.localStorage;
  }
  return {
    getItem: (k) => (memoryFallback.has(k) ? memoryFallback.get(k) : null),
    setItem: (k, v) => memoryFallback.set(k, String(v)),
    removeItem: (k) => memoryFallback.delete(k),
  };
}

function readJSON(key, fallback) {
  try {
    const raw = getStorage().getItem(key);
    if (raw === null || raw === undefined) return fallback;
    return JSON.parse(raw);
  } catch {
    return fallback;
  }
}

function writeJSON(key, value) {
  getStorage().setItem(key, JSON.stringify(value));
}

function notify() {
  for (const fn of Array.from(listeners)) {
    try {
      fn();
    } catch {
      // Listener errors should not break persistence writes.
    }
  }
}

function isISODate(value) {
  return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value);
}

function assertISODate(date) {
  if (!isISODate(date)) {
    throw new Error(`Invalid ISO date: ${String(date)}`);
  }
}

function normalizeDayLog(raw) {
  const src = raw && typeof raw === 'object' ? raw : {};
  const cravings = Number(src.cravingsHandled);
  return {
    breakfast: Boolean(src.breakfast),
    lunch: Boolean(src.lunch),
    dinner: Boolean(src.dinner),
    cravingsHandled: Number.isFinite(cravings) && cravings >= 0 ? Math.floor(cravings) : 0,
    checkIn: Boolean(src.checkIn),
  };
}

function normalizeSettings(raw) {
  const src = raw && typeof raw === 'object' ? raw : {};
  const reminders = { ...DEFAULT_SETTINGS.reminders };
  const remindersOn = { ...DEFAULT_SETTINGS.remindersOn };

  if (src.reminders && typeof src.reminders === 'object') {
    for (const key of Object.keys(reminders)) {
      const val = src.reminders[key];
      if (typeof val === 'string' && /^\d{2}:\d{2}$/.test(val)) {
        reminders[key] = val;
      }
    }
  }

  if (src.remindersOn && typeof src.remindersOn === 'object') {
    for (const key of Object.keys(remindersOn)) {
      if (key in src.remindersOn) {
        remindersOn[key] = Boolean(src.remindersOn[key]);
      }
    }
  }

  return { reminders, remindersOn };
}

function normalizeProfile(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const sex = raw.sex === 'f' ? 'f' : 'm';
  return {
    sex,
    age: Number(raw.age),
    heightCm: Number(raw.heightCm),
    startWeightKg: Number(raw.startWeightKg),
    goalWeightKg: Number(raw.goalWeightKg),
    baselineSteps: Number(raw.baselineSteps ?? 4000),
    dailyBudgetRub: Number(raw.dailyBudgetRub ?? 300),
    createdAt: typeof raw.createdAt === 'string' && raw.createdAt ? raw.createdAt : todayISO(),
  };
}

function validateProfileObject(p) {
  if (!p || typeof p !== 'object' || Array.isArray(p)) {
    throw new Error('Invalid profile object');
  }
  if (p.sex !== 'm' && p.sex !== 'f') {
    throw new Error('Invalid profile.sex');
  }
  const numFields = [
    ['age', 10, 120],
    ['heightCm', 100, 250],
    ['startWeightKg', 30, 350],
    ['goalWeightKg', 30, 350],
    ['baselineSteps', 0, 100000],
    ['dailyBudgetRub', 0, 50000],
  ];
  for (const [field, min, max] of numFields) {
    const v = Number(p[field]);
    if (!Number.isFinite(v) || v < min || v > max) {
      throw new Error(`Invalid profile.${field}`);
    }
  }
}

export function todayISO(date = new Date()) {
  const d = date instanceof Date ? date : new Date(date);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function getProfile() {
  const raw = readJSON(KEYS.profile, null);
  if (!raw || typeof raw !== 'object') return null;
  return normalizeProfile(raw);
}

export function saveProfile(profile) {
  validateProfileObject(profile);
  const normalized = normalizeProfile(profile);
  writeJSON(KEYS.profile, normalized);
  notify();
  return normalized;
}

export function getWeights() {
  const raw = readJSON(KEYS.weights, []);
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((w) => w && isISODate(w.date) && Number.isFinite(Number(w.kg)))
    .map((w) => ({ date: w.date, kg: Math.round(Number(w.kg) * 10) / 10 }))
    .sort((a, b) => a.date.localeCompare(b.date));
}

export function addWeight(date, kg) {
  assertISODate(date);
  const val = Number(kg);
  if (!Number.isFinite(val) || val < 20 || val > 400) {
    throw new Error('Invalid weight value');
  }
  const rounded = Math.round(val * 10) / 10;
  const list = getWeights().filter((w) => w.date !== date);
  list.push({ date, kg: rounded });
  list.sort((a, b) => a.date.localeCompare(b.date));
  writeJSON(KEYS.weights, list);
  notify();
  return list;
}

export function deleteWeight(date) {
  assertISODate(date);
  const list = getWeights().filter((w) => w.date !== date);
  writeJSON(KEYS.weights, list);
  notify();
  return list;
}

export function getSteps() {
  const raw = readJSON(KEYS.steps, []);
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((s) => s && isISODate(s.date) && Number.isFinite(Number(s.steps)))
    .map((s) => ({ date: s.date, steps: Math.max(0, Math.round(Number(s.steps))) }))
    .sort((a, b) => a.date.localeCompare(b.date));
}

export function setSteps(date, steps) {
  assertISODate(date);
  const val = Number(steps);
  if (!Number.isFinite(val) || val < 0 || val > 200000) {
    throw new Error('Invalid steps value');
  }
  const rounded = Math.round(val);
  const list = getSteps().filter((s) => s.date !== date);
  list.push({ date, steps: rounded });
  list.sort((a, b) => a.date.localeCompare(b.date));
  writeJSON(KEYS.steps, list);
  notify();
  return list;
}

export function getAllDayLogs() {
  const raw = readJSON(KEYS.dayLogs, {});
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const result = {};
  for (const [date, log] of Object.entries(raw)) {
    if (isISODate(date)) {
      result[date] = normalizeDayLog(log);
    }
  }
  return result;
}

export function getDayLog(date) {
  assertISODate(date);
  const all = getAllDayLogs();
  return all[date] ? { ...all[date] } : { ...DEFAULT_DAY_LOG };
}

export function updateDayLog(date, patch) {
  assertISODate(date);
  if (!patch || typeof patch !== 'object' || Array.isArray(patch)) {
    throw new Error('Invalid dayLog patch');
  }
  const all = getAllDayLogs();
  const current = all[date] || { ...DEFAULT_DAY_LOG };
  const next = normalizeDayLog({ ...current, ...patch });
  all[date] = next;
  writeJSON(KEYS.dayLogs, all);
  notify();
  return next;
}

export function getPantry() {
  const raw = readJSON(KEYS.pantry, []);
  if (!Array.isArray(raw)) return [];
  const seen = new Set();
  const out = [];
  for (const id of raw) {
    if (typeof id === 'string' && id && !seen.has(id)) {
      seen.add(id);
      out.push(id);
    }
  }
  return out;
}

export function setPantry(ids) {
  if (!Array.isArray(ids)) {
    throw new Error('Pantry ids must be an array');
  }
  const seen = new Set();
  const clean = [];
  for (const id of ids) {
    if (typeof id !== 'string' || !id) {
      throw new Error('Invalid food id in pantry');
    }
    if (!seen.has(id)) {
      seen.add(id);
      clean.push(id);
    }
  }
  writeJSON(KEYS.pantry, clean);
  notify();
  return clean;
}

export function getSettings() {
  const raw = readJSON(KEYS.settings, null);
  return normalizeSettings(raw);
}

export function saveSettings(settings) {
  if (!settings || typeof settings !== 'object' || Array.isArray(settings)) {
    throw new Error('Invalid settings object');
  }
  const normalized = normalizeSettings(settings);
  writeJSON(KEYS.settings, normalized);
  notify();
  return normalized;
}

export function exportData() {
  const payload = {
    version: 1,
    app: 'kurs',
    exportedAt: new Date().toISOString(),
    profile: getProfile(),
    weights: getWeights(),
    steps: getSteps(),
    dayLogs: getAllDayLogs(),
    pantry: getPantry(),
    settings: getSettings(),
  };
  return JSON.stringify(payload, null, 2);
}

export function importData(json) {
  if (typeof json !== 'string' || !json.trim()) {
    throw new Error('Backup must be a non-empty JSON string');
  }
  let data;
  try {
    data = JSON.parse(json);
  } catch {
    throw new Error('Invalid JSON format');
  }
  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    throw new Error('Backup root must be an object');
  }
  if (data.version !== undefined && data.version !== 1) {
    throw new Error(`Unsupported backup version: ${data.version}`);
  }

  let nextProfile = null;
  if (data.profile !== null && data.profile !== undefined) {
    validateProfileObject(data.profile);
    nextProfile = normalizeProfile(data.profile);
  }

  if (!Array.isArray(data.weights)) {
    throw new Error('Backup weights must be an array');
  }
  const weightMap = new Map();
  for (const w of data.weights) {
    if (!w || typeof w !== 'object' || !isISODate(w.date)) {
      throw new Error('Invalid weight entry in backup');
    }
    const kg = Number(w.kg);
    if (!Number.isFinite(kg) || kg < 20 || kg > 400) {
      throw new Error('Invalid weight kg in backup');
    }
    weightMap.set(w.date, { date: w.date, kg: Math.round(kg * 10) / 10 });
  }
  const nextWeights = Array.from(weightMap.values()).sort((a, b) => a.date.localeCompare(b.date));

  if (!Array.isArray(data.steps)) {
    throw new Error('Backup steps must be an array');
  }
  const stepsMap = new Map();
  for (const s of data.steps) {
    if (!s || typeof s !== 'object' || !isISODate(s.date)) {
      throw new Error('Invalid steps entry in backup');
    }
    const count = Number(s.steps);
    if (!Number.isFinite(count) || count < 0 || count > 200000) {
      throw new Error('Invalid steps count in backup');
    }
    stepsMap.set(s.date, { date: s.date, steps: Math.round(count) });
  }
  const nextSteps = Array.from(stepsMap.values()).sort((a, b) => a.date.localeCompare(b.date));

  if (!data.dayLogs || typeof data.dayLogs !== 'object' || Array.isArray(data.dayLogs)) {
    throw new Error('Backup dayLogs must be an object');
  }
  const nextDayLogs = {};
  for (const [date, log] of Object.entries(data.dayLogs)) {
    if (!isISODate(date) || !log || typeof log !== 'object' || Array.isArray(log)) {
      throw new Error(`Invalid dayLog entry: ${date}`);
    }
    nextDayLogs[date] = normalizeDayLog(log);
  }

  if (!Array.isArray(data.pantry)) {
    throw new Error('Backup pantry must be an array');
  }
  const nextPantry = [];
  const seenPantry = new Set();
  for (const id of data.pantry) {
    if (typeof id !== 'string' || !id) {
      throw new Error('Invalid pantry id in backup');
    }
    if (!seenPantry.has(id)) {
      seenPantry.add(id);
      nextPantry.push(id);
    }
  }

  if (!data.settings || typeof data.settings !== 'object' || Array.isArray(data.settings)) {
    throw new Error('Backup settings must be an object');
  }
  const nextSettings = normalizeSettings(data.settings);

  const storage = getStorage();
  if (nextProfile === null) {
    storage.removeItem(KEYS.profile);
  } else {
    writeJSON(KEYS.profile, nextProfile);
  }
  writeJSON(KEYS.weights, nextWeights);
  writeJSON(KEYS.steps, nextSteps);
  writeJSON(KEYS.dayLogs, nextDayLogs);
  writeJSON(KEYS.pantry, nextPantry);
  writeJSON(KEYS.settings, nextSettings);
  notify();
}

export function resetAll() {
  const storage = getStorage();
  for (const key of Object.values(KEYS)) {
    storage.removeItem(key);
  }
  notify();
}

export function subscribe(fn) {
  if (typeof fn !== 'function') {
    throw new Error('Subscriber must be a function');
  }
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}
