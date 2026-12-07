const PREFIX = 'kurs:v1:';

const KEYS = {
  profile: `${PREFIX}profile`,
  weights: `${PREFIX}weights`,
  steps: `${PREFIX}steps`,
  dayLogs: `${PREFIX}dayLogs`,
  pantry: `${PREFIX}pantry`,
  settings: `${PREFIX}settings`,
  routine: `${PREFIX}routine`,
  places: `${PREFIX}places`,
  schedule: `${PREFIX}schedule`,
  sleepLogs: `${PREFIX}sleepLogs`,
  spends: `${PREFIX}spends`,
};

export const STORES = {
  pyaterochka: 'Пятёрочка',
  magnit: 'Магнит',
  abrikos: 'Абрикос',
  yarche: 'Ярче!',
  mariara: 'Мария-Ра',
  other: 'Другой магазин',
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

const DEFAULT_ROUTINE = {
  bedTime: '01:00',
  wakeTime: '09:00',
  targetBedTime: '00:00',
  targetWakeTime: '08:00',
  commuteMin: 30,
  walkToStopMin: 7,
  dayBoundaryHour: 5,
};

const DEFAULT_PLACES = {
  collegeStores: [],
  homeStores: [],
  canteen: {
    enabled: false,
    closes: '15:00',
    priceMin: 150,
    priceMax: 250,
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

function isHHMM(value) {
  if (typeof value !== 'string' || !/^\d{2}:\d{2}$/.test(value)) return false;
  const [h, m] = value.split(':').map(Number);
  return h >= 0 && h <= 23 && m >= 0 && m <= 59;
}

function formatUTCDate(dt) {
  const y = dt.getUTCFullYear();
  const m = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const day = String(dt.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function addDaysUTC(iso, delta) {
  const [y, m, d] = iso.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + delta));
  return formatUTCDate(dt);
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
      if (isHHMM(val)) {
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

function normalizeRoutine(raw) {
  const src = raw && typeof raw === 'object' ? raw : {};
  const commute = Number(src.commuteMin);
  const walk = Number(src.walkToStopMin);
  const boundary = Number(src.dayBoundaryHour);

  return {
    bedTime: isHHMM(src.bedTime) ? src.bedTime : DEFAULT_ROUTINE.bedTime,
    wakeTime: isHHMM(src.wakeTime) ? src.wakeTime : DEFAULT_ROUTINE.wakeTime,
    targetBedTime: isHHMM(src.targetBedTime) ? src.targetBedTime : DEFAULT_ROUTINE.targetBedTime,
    targetWakeTime: isHHMM(src.targetWakeTime) ? src.targetWakeTime : DEFAULT_ROUTINE.targetWakeTime,
    commuteMin: Number.isFinite(commute) ? Math.min(180, Math.max(0, Math.round(commute))) : DEFAULT_ROUTINE.commuteMin,
    walkToStopMin: Number.isFinite(walk) ? Math.min(60, Math.max(0, Math.round(walk))) : DEFAULT_ROUTINE.walkToStopMin,
    dayBoundaryHour: Number.isFinite(boundary) ? Math.min(8, Math.max(0, Math.floor(boundary))) : DEFAULT_ROUTINE.dayBoundaryHour,
  };
}

function normalizeStoreList(list) {
  if (!Array.isArray(list)) return [];
  const seen = new Set();
  const out = [];
  for (const id of list) {
    if (typeof id === 'string' && id in STORES && !seen.has(id)) {
      seen.add(id);
      out.push(id);
    }
  }
  return out;
}

function normalizePlaces(raw) {
  const src = raw && typeof raw === 'object' ? raw : {};
  const c = src.canteen && typeof src.canteen === 'object' ? src.canteen : {};
  const priceMinRaw = Number(c.priceMin);
  const priceMaxRaw = Number(c.priceMax);
  const priceMin = Number.isFinite(priceMinRaw) && priceMinRaw >= 0 ? Math.round(priceMinRaw) : DEFAULT_PLACES.canteen.priceMin;
  const priceMax = Number.isFinite(priceMaxRaw) && priceMaxRaw >= priceMin ? Math.round(priceMaxRaw) : Math.max(priceMin, DEFAULT_PLACES.canteen.priceMax);

  return {
    collegeStores: normalizeStoreList(src.collegeStores),
    homeStores: normalizeStoreList(src.homeStores),
    canteen: {
      enabled: Boolean(c.enabled),
      closes: isHHMM(c.closes) ? c.closes : DEFAULT_PLACES.canteen.closes,
      priceMin,
      priceMax,
    },
  };
}

function normalizeScheduleEntry(raw) {
  if (!raw || typeof raw !== 'object') return { type: 'unknown' };
  const type = raw.type === 'college' || raw.type === 'off' ? raw.type : 'unknown';
  if (type !== 'college') return { type };
  const out = { type: 'college' };
  if (isHHMM(raw.start)) out.start = raw.start;
  if (isHHMM(raw.end)) out.end = raw.end;
  return out;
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

export function getRoutine() {
  const raw = readJSON(KEYS.routine, null);
  return normalizeRoutine(raw);
}

export function saveRoutine(routine) {
  if (!routine || typeof routine !== 'object' || Array.isArray(routine)) {
    throw new Error('Invalid routine object');
  }
  const normalized = normalizeRoutine({ ...getRoutine(), ...routine });
  writeJSON(KEYS.routine, normalized);
  notify();
  return normalized;
}

export function getPlaces() {
  const raw = readJSON(KEYS.places, null);
  return normalizePlaces(raw);
}

export function savePlaces(places) {
  if (!places || typeof places !== 'object' || Array.isArray(places)) {
    throw new Error('Invalid places object');
  }
  const current = getPlaces();
  const merged = {
    ...current,
    ...places,
    canteen: {
      ...current.canteen,
      ...(places.canteen && typeof places.canteen === 'object' ? places.canteen : {}),
    },
  };
  const normalized = normalizePlaces(merged);
  writeJSON(KEYS.places, normalized);
  notify();
  return normalized;
}

export function dayISO(date = new Date(), boundaryHour) {
  if (typeof date === 'string' && isISODate(date)) {
    return date;
  }
  const d = date instanceof Date ? new Date(date.getTime()) : new Date(date);
  const boundary = Number.isFinite(Number(boundaryHour))
    ? Number(boundaryHour)
    : getRoutine().dayBoundaryHour;

  if (d.getHours() < boundary) {
    d.setDate(d.getDate() - 1);
  }
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function todayISO(now = new Date()) {
  return dayISO(now);
}

export function mondayOf(dateISO) {
  assertISODate(dateISO);
  const [y, m, d] = dateISO.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  const dow = (dt.getUTCDay() + 6) % 7; // Monday = 0, Sunday = 6
  dt.setUTCDate(dt.getUTCDate() - dow);
  return formatUTCDate(dt);
}

function readAllSchedules() {
  const raw = readJSON(KEYS.schedule, {});
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const result = {};
  for (const [date, entry] of Object.entries(raw)) {
    if (isISODate(date)) {
      result[date] = normalizeScheduleEntry(entry);
    }
  }
  return result;
}

export function getSchedule(dateISO) {
  assertISODate(dateISO);
  const all = readAllSchedules();
  return all[dateISO] ? { ...all[dateISO] } : { type: 'unknown' };
}

export function setSchedule(dateISO, entry) {
  assertISODate(dateISO);
  if (!entry || typeof entry !== 'object' || Array.isArray(entry)) {
    throw new Error('Invalid schedule entry');
  }
  const all = readAllSchedules();
  const normalized = normalizeScheduleEntry(entry);
  all[dateISO] = normalized;
  writeJSON(KEYS.schedule, all);
  notify();
  return { ...normalized };
}

export function getWeekSchedule(mondayISO) {
  const mon = mondayOf(mondayISO);
  const all = readAllSchedules();
  const week = [];
  for (let i = 0; i < 7; i++) {
    const date = addDaysUTC(mon, i);
    const entry = all[date] ? { ...all[date] } : { type: 'unknown' };
    week.push({ date, ...entry });
  }
  return week;
}

export function copyWeek(fromMondayISO, toMondayISO) {
  const fromMon = mondayOf(fromMondayISO);
  const toMon = mondayOf(toMondayISO);
  const all = readAllSchedules();
  for (let i = 0; i < 7; i++) {
    const srcDate = addDaysUTC(fromMon, i);
    const dstDate = addDaysUTC(toMon, i);
    all[dstDate] = all[srcDate] ? { ...all[srcDate] } : { type: 'unknown' };
  }
  writeJSON(KEYS.schedule, all);
  notify();
  return getWeekSchedule(toMon);
}

export function getSleepLogs() {
  const raw = readJSON(KEYS.sleepLogs, []);
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((s) => s && isISODate(s.date) && isHHMM(s.bed) && isHHMM(s.wake))
    .map((s) => ({ date: s.date, bed: s.bed, wake: s.wake }))
    .sort((a, b) => a.date.localeCompare(b.date));
}

export function getSleepLog(dateISO) {
  assertISODate(dateISO);
  const found = getSleepLogs().find((s) => s.date === dateISO);
  return found ? { bed: found.bed, wake: found.wake } : null;
}

export function setSleepLog(dateISO, entry) {
  assertISODate(dateISO);
  const list = getSleepLogs().filter((s) => s.date !== dateISO);
  if (entry !== null && entry !== undefined) {
    if (typeof entry !== 'object' || !isHHMM(entry.bed) || !isHHMM(entry.wake)) {
      throw new Error('Invalid sleep log entry');
    }
    list.push({ date: dateISO, bed: entry.bed, wake: entry.wake });
    list.sort((a, b) => a.date.localeCompare(b.date));
  }
  writeJSON(KEYS.sleepLogs, list);
  notify();
  return entry ? { bed: entry.bed, wake: entry.wake } : null;
}

function readAllSpends() {
  const raw = readJSON(KEYS.spends, []);
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((s) => s && typeof s.id === 'string' && isISODate(s.date) && Number.isFinite(Number(s.rub)))
    .map((s) => ({
      id: s.id,
      date: s.date,
      rub: Math.max(0, Math.round(Number(s.rub))),
      where: typeof s.where === 'string' ? s.where : '',
    }))
    .sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id));
}

export function getSpends(mondayISO) {
  const all = readAllSpends();
  if (!mondayISO) return all;
  const mon = mondayOf(mondayISO);
  const sun = addDaysUTC(mon, 6);
  return all.filter((s) => s.date >= mon && s.date <= sun);
}

export function addSpend(date, rub, where = '') {
  assertISODate(date);
  const amount = Number(rub);
  if (!Number.isFinite(amount) || amount < 0 || amount > 100000) {
    throw new Error('Invalid spend amount');
  }
  const all = readAllSpends();
  const entry = {
    id: `sp_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    date,
    rub: Math.round(amount),
    where: String(where || '').trim(),
  };
  all.push(entry);
  all.sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id));
  writeJSON(KEYS.spends, all);
  notify();
  return entry;
}

export function deleteSpend(id) {
  if (typeof id !== 'string' || !id) {
    throw new Error('Invalid spend id');
  }
  const all = readAllSpends().filter((s) => s.id !== id);
  writeJSON(KEYS.spends, all);
  notify();
  return all;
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
    version: 2,
    app: 'kurs',
    exportedAt: new Date().toISOString(),
    profile: getProfile(),
    weights: getWeights(),
    steps: getSteps(),
    dayLogs: getAllDayLogs(),
    pantry: getPantry(),
    settings: getSettings(),
    routine: getRoutine(),
    places: getPlaces(),
    schedule: readAllSchedules(),
    sleepLogs: getSleepLogs(),
    spends: readAllSpends(),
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
  if (data.version !== undefined && data.version !== 1 && data.version !== 2) {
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

  // v2 optional keys (graceful migration from v1 backups)
  const nextRoutine =
    data.routine !== undefined && data.routine !== null
      ? normalizeRoutine(data.routine)
      : { ...DEFAULT_ROUTINE };

  const nextPlaces =
    data.places !== undefined && data.places !== null
      ? normalizePlaces(data.places)
      : normalizePlaces(DEFAULT_PLACES);

  const nextSchedule = {};
  if (data.schedule !== undefined && data.schedule !== null) {
    if (typeof data.schedule !== 'object' || Array.isArray(data.schedule)) {
      throw new Error('Backup schedule must be an object');
    }
    for (const [date, entry] of Object.entries(data.schedule)) {
      if (!isISODate(date)) {
        throw new Error(`Invalid schedule date: ${date}`);
      }
      nextSchedule[date] = normalizeScheduleEntry(entry);
    }
  }

  const nextSleepLogs = [];
  if (data.sleepLogs !== undefined && data.sleepLogs !== null) {
    if (!Array.isArray(data.sleepLogs)) {
      throw new Error('Backup sleepLogs must be an array');
    }
    const sleepMap = new Map();
    for (const s of data.sleepLogs) {
      if (!s || typeof s !== 'object' || !isISODate(s.date) || !isHHMM(s.bed) || !isHHMM(s.wake)) {
        throw new Error('Invalid sleepLog entry in backup');
      }
      sleepMap.set(s.date, { date: s.date, bed: s.bed, wake: s.wake });
    }
    nextSleepLogs.push(...Array.from(sleepMap.values()).sort((a, b) => a.date.localeCompare(b.date)));
  }

  const nextSpends = [];
  if (data.spends !== undefined && data.spends !== null) {
    if (!Array.isArray(data.spends)) {
      throw new Error('Backup spends must be an array');
    }
    for (const s of data.spends) {
      if (!s || typeof s !== 'object' || typeof s.id !== 'string' || !isISODate(s.date) || !Number.isFinite(Number(s.rub))) {
        throw new Error('Invalid spend entry in backup');
      }
      nextSpends.push({
        id: s.id,
        date: s.date,
        rub: Math.max(0, Math.round(Number(s.rub))),
        where: typeof s.where === 'string' ? s.where : '',
      });
    }
    nextSpends.sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id));
  }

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
  writeJSON(KEYS.routine, nextRoutine);
  writeJSON(KEYS.places, nextPlaces);
  writeJSON(KEYS.schedule, nextSchedule);
  writeJSON(KEYS.sleepLogs, nextSleepLogs);
  writeJSON(KEYS.spends, nextSpends);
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
