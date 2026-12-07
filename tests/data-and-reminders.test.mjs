import test from 'node:test';
import assert from 'node:assert/strict';

import { FOODS, FOOD_BY_ID } from '../js/data/foods.js';
import { LUNCHES } from '../js/data/lunches.js';
import { CRAVINGS } from '../js/data/cravings.js';
import { TIPS } from '../js/data/tips.js';
import { buildIcs, icsDataUrl } from '../js/core/reminders.js';

const ALLOWED_CATEGORIES = new Set([
  'protein',
  'carb',
  'veg',
  'ready',
  'dairy',
  'bread',
  'sauce',
  'sweet',
  'fruit',
]);

test('foods.js meets count and schema requirements', () => {
  assert.ok(FOODS.length >= 45, `Expected >=45 foods, got ${FOODS.length}`);
  const ids = new Set();
  for (const f of FOODS) {
    assert.ok(f.id && !ids.has(f.id), `Duplicate or empty food id: ${f.id}`);
    ids.add(f.id);
    assert.ok(f.name);
    assert.ok(ALLOWED_CATEGORIES.has(f.category), `Invalid category ${f.category}`);
    assert.ok(f.unit);
    assert.ok(f.gramsPerUnit > 0);
    assert.ok(f.kcalPer100 >= 0);
    assert.ok(f.proteinPer100 >= 0);
    assert.ok(f.portion && f.portion.default > 0 && f.portion.max >= f.portion.default);
    if (f.swap) {
      assert.ok(FOOD_BY_ID[f.swap], `Invalid swap reference ${f.swap} on ${f.id}`);
    }
  }
});

test('lunches.js meets count, prices, and schema requirements', () => {
  assert.ok(LUNCHES.length >= 20, `Expected >=20 lunches, got ${LUNCHES.length}`);
  assert.ok(LUNCHES.some((l) => l.totalRub === 0), 'Must include 0 rub homemade lunchbox');

  for (const l of LUNCHES) {
    assert.ok(l.id && l.title && l.store);
    assert.ok(Array.isArray(l.items) && l.items.length > 0);
    const sum = l.items.reduce((acc, it) => acc + it.priceRub, 0);
    assert.equal(sum, l.totalRub, `Price mismatch in ${l.id}`);
    assert.ok(l.satiety >= 1 && l.satiety <= 5);
    assert.equal(typeof l.needsMicrowave, 'boolean');
  }
});

test('tips.js and cravings.js meet content requirements', () => {
  assert.ok(TIPS.length >= 60, `Expected >=60 tips, got ${TIPS.length}`);
  assert.ok(TIPS.every((t) => typeof t === 'string' && t.trim().length > 10));
  assert.ok(CRAVINGS.steps.length >= 3);
  assert.ok(CRAVINGS.snackOptions.length >= 5);
});

test('reminders buildIcs and icsDataUrl produce valid CRLF VCALENDAR', () => {
  const settings = {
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
      walk: false,
      evening: true,
      weigh: false,
    },
  };

  const ics = buildIcs(settings);
  assert.ok(ics.startsWith('BEGIN:VCALENDAR\r\n'));
  assert.ok(ics.endsWith('END:VCALENDAR\r\n'));

  // Every line break must be CRLF
  const withoutCrlf = ics.replace(/\r\n/g, '');
  assert.equal(withoutCrlf.includes('\n'), false);
  assert.equal(withoutCrlf.includes('\r'), false);

  const eventCount = (ics.match(/BEGIN:VEVENT/g) || []).length;
  assert.equal(eventCount, 3);
  assert.equal((ics.match(/END:VEVENT/g) || []).length, 3);
  assert.equal((ics.match(/RRULE:FREQ=DAILY/g) || []).length, 3);
  assert.equal((ics.match(/ACTION:DISPLAY/g) || []).length, 3);
  assert.equal((ics.match(/TRIGGER:PT0M/g) || []).length, 3);
  assert.ok(ics.includes('DTSTART:20260101T080000\r\n'));
  assert.ok(ics.includes('DTEND:20260101T080500\r\n'));

  // Stable UIDs across repeated calls
  assert.equal(buildIcs(settings), ics);

  const url = icsDataUrl(settings);
  assert.ok(url.startsWith('data:text/calendar;charset=utf-8,'));
  assert.equal(decodeURIComponent(url.slice('data:text/calendar;charset=utf-8,'.length)), ics);
});
