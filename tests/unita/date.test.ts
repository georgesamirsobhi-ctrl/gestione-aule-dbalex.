import assert from 'node:assert/strict';
import { test } from 'node:test';

import { dataLocale, elencoGiorni, generaDateRipetizione } from '../../src/utils/date-app';

for (const fuso of ['Africa/Cairo', 'Europe/Rome', 'America/New_York']) {
  test(`le date non slittano di un giorno (${fuso})`, () => {
    process.env.TZ = fuso;
    assert.equal(dataLocale(new Date('2027-01-11T00:00:00')), '2027-01-11');
    assert.equal(dataLocale(new Date('2027-01-11T23:59:00')), '2027-01-11');
    assert.deepEqual(generaDateRipetizione('2027-01-11', '2027-02-01'), ['2027-01-11', '2027-01-18', '2027-01-25', '2027-02-01']);
    assert.deepEqual(elencoGiorni('2027-01-11', '2027-01-13', 1, 731), ['2027-01-11', '2027-01-12', '2027-01-13']);
  });
  test(`il cambio dell'ora legale non salta né ripete giorni (${fuso})`, () => {
    process.env.TZ = fuso;
    const anno = elencoGiorni('2027-01-01', '2027-12-31', 1, 731);
    assert.equal(anno.length, 365);
    assert.equal(new Set(anno).size, 365);
  });
}

test('limiti e date mancanti', () => {
  assert.deepEqual(elencoGiorni('2027-01-11', '', 1, 10), []);
  assert.deepEqual(elencoGiorni('2027-01-11', '2027-01-10', 1, 10), []);
  assert.equal(elencoGiorni('2027-01-01', '2030-01-01', 1, 10).length, 10);
});
