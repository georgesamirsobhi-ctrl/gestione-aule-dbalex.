import assert from 'node:assert/strict';
import { test } from 'node:test';

import { caselleMese } from '../../src/utils/calendario';

test('ogni giorno sta sotto il giorno della settimana giusto', () => {
  for (const m of ['2026-12', '2027-01', '2027-02', '2028-02', '2027-08']) {
    const settimane = caselleMese(m);
    settimane.forEach((s) => {
      assert.equal(s.length, 7);
      s.forEach((g, i) => g && assert.equal((new Date(`${g}T12:00:00Z`).getUTCDay() + 6) % 7, i));
    });
    assert.equal(settimane.flat().filter(Boolean).length, new Date(Date.UTC(+m.slice(0, 4), +m.slice(5), 0)).getUTCDate());
  }
});
