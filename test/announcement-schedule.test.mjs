import assert from 'node:assert/strict';
import test from 'node:test';
import { millisecondsUntilNextScheduleChange, seasonalBoundariesForYear, selectAnnouncement, selectSeasonalState } from '../src/lib/announcement-schedule.mjs';

const at = (value) => new Date(value);
const noEffects = { snow: false, decorations: false, greeting: null, fireworks: null };
const fullNewYear = { ...noEffects, greeting: 'Frohes Neues Jahr', fireworks: 'newyear' };

const christmas = { ...noEffects, snow: true, decorations: true, greeting: 'Frohe Weihnachten' };

test('production Nuudel snapshot from 14 December 2026 cannot reactivate New Year 2026', () => {
  const trainings = [
    '2026-12-15', '2026-12-22', '2027-01-12', '2027-01-19', '2027-01-26',
    '2027-02-02', '2027-02-09', '2027-02-16', '2027-02-23', '2027-03-02',
    '2027-03-09', '2027-03-16', '2027-04-06', '2027-04-13', '2027-04-20',
    '2027-04-27', '2027-05-04', '2027-05-11', '2027-05-18', '2027-05-25',
    '2027-06-01', '2027-06-08', '2027-06-15', '2027-06-22', '2027-08-10',
  ].map((date) => ({ date }));
  const withoutDecember22 = trainings.filter(({ date }) => date !== '2026-12-22');

  assert.equal(seasonalBoundariesForYear(2025, trainings).newyearEnd, null);
  assert.deepEqual(selectSeasonalState({ now: at('2026-12-14T20:00:00+01:00'), trainings }), noEffects);
  for (const list of [trainings, withoutDecember22]) {
    assert.deepEqual(selectSeasonalState({ now: at('2026-12-15T21:59:59.999+01:00'), trainings: list }), noEffects);
  }
  const december15 = at('2026-12-15T22:00:00+01:00');
  assert.deepEqual(selectSeasonalState({ now: december15, trainings }), noEffects);
  assert.deepEqual(selectSeasonalState({ now: december15, trainings: withoutDecember22 }), christmas);
  assert.deepEqual(selectSeasonalState({ now: at('2026-12-22T22:00:00+01:00'), trainings }), christmas);
  assert.deepEqual(selectSeasonalState({ now: at('2027-01-11T23:59:59.999+01:00'), trainings }), fullNewYear);
  assert.deepEqual(selectSeasonalState({ now: at('2027-01-12T00:00:00+01:00'), trainings }), noEffects);
});

test('missing January history and future-only lists cannot activate effects in other months', () => {
  const withoutJanuary = [{ date: '2027-02-02' }, { date: '2027-11-30' }];
  const january = [{ date: '2027-01-12' }, { date: '2027-01-19' }];
  const complete = [...withoutJanuary, ...january];
  const remaining = [...withoutJanuary, january[1]];
  const january12 = at('2027-01-12T00:00:00+01:00');
  assert.deepEqual(selectSeasonalState({ now: january12, trainings: complete }), noEffects);
  assert.deepEqual(selectSeasonalState({ now: january12, trainings: remaining }), fullNewYear);
  assert.deepEqual(selectSeasonalState({ now: january12, trainings: withoutJanuary }), noEffects);
  assert.deepEqual(selectSeasonalState({ now: at('2027-01-01T23:59:59.999+01:00'), trainings: withoutJanuary }), fullNewYear);
  assert.deepEqual(selectSeasonalState({ now: at('2027-01-02T00:00:00+01:00'), trainings: withoutJanuary }), noEffects);

  for (let month = 2; month <= 11; month += 1) {
    const now = new Date(Date.UTC(2027, month - 1, 15, 12));
    for (const trainings of [complete, remaining, withoutJanuary]) {
      assert.deepEqual(selectSeasonalState({ now, trainings }), noEffects, now.toISOString());
    }
  }

  const onlyFuture = [{ date: '2028-01-11' }, { date: '2028-02-01' }];
  assert.deepEqual(selectSeasonalState({ now: at('2027-12-14T12:00:00+01:00'), trainings: onlyFuture }), noEffects);
  assert.deepEqual(selectSeasonalState({ now: at('2027-12-01T12:00:00+01:00'), trainings: complete }), noEffects);
  assert.deepEqual(selectSeasonalState({ now: at('2027-12-24T00:00:00+01:00'), trainings: complete }), christmas);
});

test('the Berlin year transition stays bounded across calendar years', () => {
  for (const [year, firstTraining] of [[2026, '2027-01-12'], [2027, '2028-01-11'], [2028, '2029-01-09']]) {
    const trainings = [{ date: firstTraining }, { date: (year + 1) + '-02-06' }];
    const end = at(firstTraining + 'T00:00:00+01:00');
    assert.equal(selectSeasonalState({ now: at(year + '-12-31T23:59:59.999+01:00'), trainings }).fireworks, 'silvester');
    assert.deepEqual(selectSeasonalState({ now: at((year + 1) + '-01-01T00:00:00+01:00'), trainings }), fullNewYear);
    assert.deepEqual(selectSeasonalState({ now: new Date(end.getTime() - 1), trainings }), fullNewYear);
    assert.deepEqual(selectSeasonalState({ now: end, trainings }), noEffects);
  }
});

test('Christmas starts at 22:00 on the last valid training day and ends at December 27', () => {
  const trainings = [{ date: '2026-12-15' }, { date: '2026-12-22' }, { date: '2026-12-29' }];
  assert.equal(selectSeasonalState({ now: at('2026-12-22T20:59:59.999Z'), trainings }).greeting, null);
  assert.deepEqual(selectSeasonalState({ now: at('2026-12-22T21:00:00Z'), trainings }), { snow: true, decorations: true, greeting: 'Frohe Weihnachten', fireworks: null });
  assert.deepEqual(selectSeasonalState({ now: at('2026-12-26T22:59:59.999Z'), trainings }), { snow: true, decorations: true, greeting: 'Frohe Weihnachten', fireworks: null });
  assert.deepEqual(selectSeasonalState({ now: at('2026-12-26T23:00:00Z'), trainings }), { snow: false, decorations: false, greeting: 'Guten Rutsch', fireworks: null });
});

test('Full New Year effects run until midnight on the first valid training day', () => {
  const trainings = [{ date: '2027-01-12' }, { date: '2027-01-19' }];
  assert.deepEqual(selectSeasonalState({ now: at('2026-12-30T22:59:59.999Z'), trainings }), { snow: false, decorations: false, greeting: 'Guten Rutsch', fireworks: null });
  assert.equal(selectSeasonalState({ now: at('2026-12-30T23:00:00Z'), trainings }).fireworks, 'silvester');
  assert.deepEqual(selectSeasonalState({ now: at('2026-12-31T23:00:00Z'), trainings }), fullNewYear);
  const januarySecond = at('2027-01-01T23:00:00Z');
  const end = at('2027-01-11T23:00:00Z');
  assert.deepEqual(selectSeasonalState({ now: januarySecond, trainings }), fullNewYear);
  assert.deepEqual(selectSeasonalState({ now: new Date(end.getTime() - 1), trainings }), fullNewYear);
  assert.deepEqual(selectSeasonalState({ now: end, trainings }), noEffects);
  assert.equal(millisecondsUntilNextScheduleChange(at('2027-01-01T12:00:00Z'), trainings), end.getTime() - at('2027-01-01T12:00:00Z').getTime());
});

test('annual boundaries follow each year’s current Nuudel dates', () => {
  const first = [{ date: '2026-12-15' }, { date: '2027-01-12' }];
  const changed = [{ date: '2026-01-13' }, { date: '2026-12-22' }, { date: '2027-01-13' }];
  assert.deepEqual(seasonalBoundariesForYear(2026, first), { christmasStart: '2026-12-15T22:00:00.000', newyearEnd: '2027-01-12T00:00:00.000' });
  assert.deepEqual(seasonalBoundariesForYear(2026, changed), { christmasStart: '2026-12-22T22:00:00.000', newyearEnd: '2027-01-13T00:00:00.000' });
  assert.equal(selectSeasonalState({ now: at('2026-12-15T21:00:00Z'), trainings: changed }).greeting, null);
  assert.equal(selectSeasonalState({ now: at('2026-12-22T21:00:00Z'), trainings: changed }).greeting, 'Frohe Weihnachten');
  assert.deepEqual(seasonalBoundariesForYear(2027, [{ date: '2027-12-19' }, { date: '2028-01-09' }]), { christmasStart: '2027-12-19T22:00:00.000', newyearEnd: '2028-01-09T00:00:00.000' });
});

test('missing Nuudel dates use the safe Christmas fallback and only the known New Year day', () => {
  assert.deepEqual(selectSeasonalState({ now: at('2026-12-23T22:59:59.999Z') }), noEffects);
  assert.equal(selectSeasonalState({ now: at('2026-12-23T23:00:00Z') }).greeting, 'Frohe Weihnachten');
  assert.deepEqual(selectSeasonalState({ now: at('2027-01-01T12:00:00Z') }), fullNewYear);
  assert.deepEqual(selectSeasonalState({ now: at('2027-01-01T23:00:00Z') }), noEffects);
});

test('Berlin schedule is independent of visitor timezone', () => {
  const trainings = [{ date: '2027-01-12' }];
  assert.deepEqual(selectSeasonalState({ now: at('2026-12-31T23:00:00Z'), trainings }), selectSeasonalState({ now: at('2027-01-01T13:00:00+14:00'), trainings }));
});

test('local preview profiles remain separate and production ignores their parameters', () => {
  assert.deepEqual(selectSeasonalState({ preview: 'snow', allowPreview: true }), { snow: true, decorations: false, greeting: null, fireworks: null });
  assert.equal(selectSeasonalState({ preview: 'christmas', allowPreview: true }).greeting, 'Frohe Weihnachten');
  assert.deepEqual(selectSeasonalState({ preview: 'guten-rutsch', allowPreview: true }).fireworks, null);
  assert.equal(selectSeasonalState({ preview: 'newyear-eve', allowPreview: true }).fireworks, 'silvester');
  assert.deepEqual(selectSeasonalState({ preview: 'newyear', allowPreview: true }), fullNewYear);
  assert.deepEqual(selectSeasonalState({
    preview: 'newyear-greeting', allowPreview: true, now: at('2027-01-01T12:00:00Z'),
  }), fullNewYear);
  assert.deepEqual(selectSeasonalState({ preview: 'none', allowPreview: true }), noEffects);
  for (const preview of ['auto', 'none', 'snow', 'snow-only', 'christmas', 'christmas-full', 'guten-rutsch', 'newyear-eve', 'newyear', 'newyear-greeting', 'party']) {
    assert.deepEqual(selectSeasonalState({ preview, allowPreview: false, now: at('2026-12-14T12:00:00Z') }), noEffects);
    assert.deepEqual(selectSeasonalState({ preview, allowPreview: false, now: at('2027-01-01T12:00:00Z') }), fullNewYear);
  }
  assert.equal(selectAnnouncement({ preview: 'party', allowPreview: true })?.id, 'party-2026');
  assert.equal(selectAnnouncement({ preview: 'party', allowPreview: false, now: at('2026-12-14T12:00:00Z') }), null);
});
