// Le liste dei ruoli sono scritte in tre posti (app, regole del database, funzione sul server):
// questa prova fallisce se una resta indietro.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

import * as permessi from '../../src/utils/permessi';
import { fasceSovrapposte } from '../../src/utils/prenotazioni-aule';

const regole = readFileSync('firestore.rules', 'utf8');
const righe = Object.fromEntries(permessi.RIGHE_TABELLA_PERMESSI.map((r) => [r.permessoKey, r.defaultFn]));

function ruoliNelleRegole(chiave: string): string[][] {
  const ufficio = /function ruoliUfficio\(\) \{\s*return (\[[^\]]*\])/.exec(regole)![1];
  const testo = regole.replaceAll('ruoliUfficio(),', `${ufficio},`);
  const re = new RegExp(`(?:ruoloOPermesso|permessoEffettivo)\\(\\[([^\\]]*)\\],\\s*'${chiave}'\\)`, 'g');
  return [...testo.matchAll(re)].map((m) => [...m[1].matchAll(/'([^']+)'/g)].map((x) => x[1]).sort());
}

for (const chiave of [
  'puoGestireUtenti', 'puoModificareProfili', 'puoGestireBlocchi', 'puoApprovarePrenotazioni', 'puoGestireAule',
  'puoGestireClassi', 'puoGestireManutenzione', 'puoGestireAulaStudio', 'puoConfermareInsegnanti',
  'puoGestireDominiEmail', 'puoGestireManuali', 'puoVedereRegistroAttivita', 'puoResettareDati',
  'puoAssegnarePermessiRuoliPersonalizzati', 'puoVedereProfili', 'puoEsportareUtentiPrenotazioni',
  'puoEsportarePrenotazioniSegnalazioni',
]) {
  test(`${chiave}: app e regole hanno gli stessi ruoli`, () => {
    const attesi = permessi.RUOLI_TUTTI.filter((r) => righe[chiave](r)).sort();
    const trovate = ruoliNelleRegole(chiave);
    assert.ok(trovate.length > 0, 'permesso assente nelle regole');
    trovate.forEach((lista) => assert.deepEqual(lista, attesi));
  });
}

test('elenco utenti: app e regole usano gli stessi permessi', () => {
  const corpo = /function leggeUtenti\(\) \{([\s\S]*?)\n    \}/.exec(regole)![1]
    .replace('gestioneUtenti()', "'puoGestireUtenti'").replace('gestioneBlocchi()', "'puoGestireBlocchi'").replace('modificaProfili()', "'puoModificareProfili'");
  const nelleRegole = [...new Set([...corpo.matchAll(/'(puo\w+)'/g)].map((m) => m[1]))].sort();
  assert.deepEqual(nelleRegole, Object.keys(permessi.PERMESSI_ELENCO_UTENTI).sort());
});

test('dati di prenotazioni e segnalazioni: app e regole usano gli stessi permessi', () => {
  const chiavi = (nome: string) => {
    const corpo = new RegExp(`function ${nome}\\(\\) \\{([\\s\\S]*?)\\n    \\}`).exec(regole)![1]
      .replace('approvatori()', "'puoApprovarePrenotazioni'").replace('strutturaStaff()', "'puoGestireAule'").replace('manutenzioneStaff()', "'puoGestireManutenzione'");
    return [...new Set([...corpo.matchAll(/'(puo\w+)'/g)].map((m) => m[1]))].sort();
  };
  assert.deepEqual(chiavi('leggePrenotazioni'), Object.keys(permessi.PERMESSI_DATI_PRENOTAZIONI).sort());
  assert.deepEqual(chiavi('leggeSegnalazioni'), Object.keys(permessi.PERMESSI_DATI_SEGNALAZIONI).sort());
  for (const role of ['utente', 'studente', 'insegnante', 'manutentore', 'assistenteAulaStudioIpi']) assert.equal(permessi.vedeDatiPrenotazioni({ role }), false, role);
  for (const role of ['studente', 'insegnante', 'TEVT', 'segreteria']) assert.equal(permessi.vedeDatiSegnalazioni({ role }), false, role);
});

test('elenco utenti: chi vede cosa', () => {
  const vede = (role: string, permessiSovrascritti?: any) => permessi.utentiVisibili({ role, permessiSovrascritti });
  for (const r of ['utente', 'studente', 'insegnante', 'TEVT', 'segreteriaTevt', 'manutentore']) assert.equal(vede(r), 'nessuno', r);
  for (const r of ['gestore', 'economo', ...permessi.RUOLI_TIPO_SEGRETERIA]) assert.equal(vede(r), 'tutti', r);
  for (const r of ['assistenteAulaStudioIpi', 'assistenteAulaStudioMedie']) assert.equal(vede(r), 'insegnanti', r);
  assert.equal(vede('studente', { puoVedereProfili: true }), 'tutti');
  assert.equal(vede('TEVT', { puoGestireAulaStudio: true }), 'insegnanti');
});

test('la funzione che elimina gli utenti usa gli stessi ruoli', () => {
  const api = readFileSync('api/delete-user.js', 'utf8');
  const lista = [.../RUOLI_TIPO_SEGRETERIA = \[([^\]]*)\]/.exec(api)![1].matchAll(/'([^']+)'/g)].map((x) => x[1]).sort();
  assert.deepEqual(lista, [...permessi.RUOLI_TIPO_SEGRETERIA].sort());
});

test('fasce sovrapposte', () => {
  assert.equal(fasceSovrapposte(['08:00-09:00'], ['09:00-10:00']), false);
  assert.equal(fasceSovrapposte(['08:00-09:00'], ['08:30-09:30']), true);
  assert.equal(fasceSovrapposte(['08:00-09:00', '11:00-12:00'], ['11:00-12:00']), true);
  assert.equal(fasceSovrapposte(undefined, ['11:00-12:00']), false);
});
