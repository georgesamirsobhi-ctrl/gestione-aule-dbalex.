// Le regole usate dal server sono una copia generata da quelle dell'app: qui si controlla che sia aggiornata.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { test } from 'node:test';

const { generaRegoleServer, DESTINAZIONE } = createRequire(__filename)('../../scripts/regole-server.js');

test('copia delle regole per il server aggiornata (altrimenti: npm run server:regole)', () => {
  const uguale = (s: string) => s.replace(/\r\n/g, '\n');
  assert.ok(uguale(readFileSync(DESTINAZIONE, 'utf8')) === uguale(generaRegoleServer()));
});
