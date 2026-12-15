import assert from 'node:assert/strict';
import test from 'node:test';
import { millisecondsUntilNextScheduleChange, selectAnnouncement, selectSeasonalState } from '../src/lib/announcement-schedule.mjs';

const at = (value) => new Date(value);
const normal = { snow: false, decorations: false, greeting: null, fireworks: null };
const advent = { ...normal, snow: true, decorations: true, greeting: 'Besinnliche Feiertage' };
const christmas = { ...advent, greeting: 'Frohe Weihnachten' };
const rutsch = { ...normal, greeting: 'Guten Rutsch' };
const silvester = { ...rutsch, fireworks: 'silvester' };
const newyear = { ...normal, greeting: 'Frohes Neues Jahr', fireworks: 'newyear' };

test('all Berlin seasonal boundaries switch the profile and timer at the exact instant', () => {
  for (const [adventDate, endDate] of [
    ['2026-12-14', '2027-01-12'],
    ['2027-12-13', '2028-01-11'],
    ['2028-12-11', '2029-01-09'],
    ['2029-12-10', '2030-01-08'], // January 1 is a Tuesday.
    ['2030-12-09', '2031-01-14'], // December 24 is a Tuesday and is excluded.
  ]) {
    const december = adventDate.slice(0, 7);
    const january = endDate.slice(0, 7);
    for (const [localTime, before, after] of [
      [adventDate + 'T00:00:00', normal, advent],
      [december + '-24T00:00:00', advent, christmas],
      [december + '-27T00:00:00', christmas, rutsch],
      [december + '-31T00:00:00', rutsch, silvester],
      [january + '-01T00:00:00', silvester, newyear],
      [endDate + 'T20:00:00', newyear, normal],
    ]) {
      const now = at(localTime + '+01:00');
      const previous = new Date(now.getTime() - 1);
      assert.deepEqual(selectSeasonalState({ now: previous }), before, localTime);
      assert.deepEqual(selectSeasonalState({ now }), after, localTime);
      assert.deepEqual(selectSeasonalState({ now: new Date(now.getTime() + 1) }), after, localTime);
      assert.equal(millisecondsUntilNextScheduleChange(previous), 1, localTime);
    }
    assert.deepEqual(selectSeasonalState({ now: at(endDate + 'T19:59:59+01:00') }), newyear);
  }
});

test('the 2026 production Nuudel snapshot and missing or changed history cannot reactivate New Year', () => {
  const snapshot = [
    '2026-12-15', '2026-12-22', '2027-01-12', '2027-01-19', '2027-01-26',
    '2027-02-02', '2027-02-09', '2027-02-16', '2027-02-23', '2027-03-02',
    '2027-03-09', '2027-03-16', '2027-04-06', '2027-04-13', '2027-04-20',
    '2027-04-27', '2027-05-04', '2027-05-11', '2027-05-18', '2027-05-25',
    '2027-06-01', '2027-06-08', '2027-06-15', '2027-06-22', '2027-08-10',
  ];
  for (const dates of [snapshot, snapshot.slice(1), snapshot.slice(2), ['2026-01-13', '2026-12-01', '2027-01-05'], []]) {
    const trainings = dates.map((date) => ({ date }));
    for (const [date, expected] of [
      ['2026-12-13T23:59:59+01:00', normal],
      ['2026-12-14T20:00:00+01:00', advent],
      ['2026-12-15T20:00:00+01:00', advent],
      ['2027-01-02T00:00:00+01:00', newyear],
      ['2027-01-12T20:00:00+01:00', normal],
    ]) {
      const now = at(date);
      assert.deepEqual(selectSeasonalState({ now, trainings }), expected);
      assert.equal(millisecondsUntilNextScheduleChange(now, trainings), millisecondsUntilNextScheduleChange(now));
    }
  }
  assert.deepEqual(selectSeasonalState({ now: at('2026-12-15T20:00:00+01:00') }), advent);
});

test('the ordinary season cannot inherit holiday effects or overflow a browser timeout', () => {
  for (let month = 1; month <= 11; month += 1) {
    const now = new Date(Date.UTC(2027, month - 1, 15, 12));
    assert.deepEqual(selectSeasonalState({ now }), normal);
    const delay = millisecondsUntilNextScheduleChange(now);
    assert(delay > 0 && delay <= 2 ** 31 - 1);
  }
  assert.deepEqual(selectSeasonalState({ now: at('2027-12-01T12:00:00+01:00') }), normal);
});

test('Berlin schedule is independent of visitor timezone', () => {
  assert.deepEqual(selectSeasonalState({ now: at('2026-12-31T23:00:00Z') }), newyear);
  assert.deepEqual(selectSeasonalState({ now: at('2027-01-01T13:00:00+14:00') }), newyear);
});

test('local previews preserve their profiles and production ignores every preview value', () => {
  const previews = {
    none: normal,
    snow: { ...normal, snow: true },
    'snow-only': { ...normal, snow: true },
    'besinnliche-feiertage': advent,
    'christmas-full': christmas,
    christmas,
    'guten-rutsch': rutsch,
    'newyear-eve': silvester,
    newyear,
    'newyear-greeting': newyear,
  };
  for (const [preview, expected] of Object.entries(previews)) {
    assert.deepEqual(selectSeasonalState({ preview, allowPreview: true }), expected);
  }
  for (const preview of [...Object.keys(previews), 'auto', 'party']) {
    assert.deepEqual(selectSeasonalState({ preview, allowPreview: false, now: at('2026-12-15T12:00:00Z') }), advent);
    assert.deepEqual(selectSeasonalState({ preview, allowPreview: false, now: at('2026-08-01T12:00:00Z') }), normal);
  }
  assert.equal(selectAnnouncement({ preview: 'party', allowPreview: true })?.id, 'party-2026');
  assert.equal(selectAnnouncement({ preview: 'party', allowPreview: false, now: at('2026-12-15T12:00:00Z') }), null);
});
