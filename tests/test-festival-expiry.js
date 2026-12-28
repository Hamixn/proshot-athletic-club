import assert from 'node:assert/strict';
import { test } from 'node:test';
import { PROSHOT_FESTIVAL_CONFIG, isFestivalActive, isFestivalEligible, computePriceCell, getPlanById } from '../frontend/src/data/plans.ts';

const cutoff = Date.parse('2027-01-06T00:00:00+03:30');
const extension = Date.parse('2027-01-01T00:00:00+03:30');
test('festival stays available during the five-day extension and expires at Tehran midnight', () => {
  assert.equal(Date.parse(PROSHOT_FESTIVAL_CONFIG.deadlineIso), cutoff);
  assert.equal(PROSHOT_FESTIVAL_CONFIG.dateWindowLabel, '۱ تا ۱۵ دی‌ماه ۱۴۰۵');
  for (const now of [extension, cutoff - 1]) assert.equal(isFestivalActive(now), true);
  for (const now of [cutoff, cutoff + 1]) assert.equal(isFestivalActive(now), false);
});

test('only approved branch and plan combinations are eligible while the offer is active', () => {
  for (const slug of ['premium', 'plus-women', 'plus-men', 'standard-men', 'standard-women']) {
    for (const months of [1, 2, 3, 6]) {
      for (const sessions of [8, 12, 16, 26]) {
        const expected = slug !== 'premium' && months === 3 && [16, 26].includes(sessions);
        assert.equal(isFestivalEligible(slug, months, sessions, cutoff - 1), expected);
        assert.equal(isFestivalEligible(slug, months, sessions, cutoff), false);
      }
    }
  }
});

test('regular pricing and plan IDs survive expiry without the festival badge', () => {
  const original = Date.now;
  try {
    Date.now = () => cutoff - 1;
    const before = computePriceCell('plus-women', 'public', 16, 3);
    assert.equal(before.isFestivalEligible, true);
    assert.equal(getPlanById(before.id).badge, 'شامل جشنواره');
    Date.now = () => cutoff;
    const after = computePriceCell('plus-women', 'public', 16, 3);
    assert.deepEqual(after, { ...before, isFestivalEligible: false });
    assert.equal(getPlanById(after.id).badge, undefined);
    assert.equal(getPlanById(after.id).priceToman, before.finalToman);
    assert.equal(getPlanById('premium-36s-3m').priceToman, 83_700_000);
  } finally {
    Date.now = original;
  }
});
