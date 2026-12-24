// Le regole usate dal server sono una copia generata da quelle dell'app: qui si controlla che sia aggiornata.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { test } from 'node:test';

const { generaRegoleServer, DESTINAZIONE } = createRequire(__filename)('../../scripts/regole-server.js');

test('copia delle regole per il server aggiornata (altrimenti: npm run server:regole)', () => {
  const uguale = (s: string) => s.replace(/\r\n/g, '\n');
  assert.ok(uguale(readFileSync(DESTINAZIONE, 'utf8')) === uguale(generaRegoleServer()));
});

test('le funzioni si caricano su Vercel, che non accetta require() di moduli ESM', () => {
  const codice = "require('./api/notifica.js'); require('./api/delete-user.js');";
  const r = spawnSync(process.execPath, ['--no-experimental-require-module', '-e', codice], {
    encoding: 'utf8', env: { ...process.env, NODE_OPTIONS: '', FIREBASE_PROJECT_ID: 'demo-prova', FIRESTORE_EMULATOR_HOST: '127.0.0.1:1' },
  });
  assert.equal(r.status, 0, r.stderr);
});
