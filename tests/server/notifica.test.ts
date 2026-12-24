// Prove delle funzioni sul server con emulatori e dati finti: chi viene avvisato, chi non può chiamarle.
import assert from 'node:assert/strict';
import { after, before, beforeEach, test } from 'node:test';

import { avvia, pushRicevuti } from '../strumenti/server-prova';

const RUOLI: Record<string, any> = {
  dir: { role: 'gestore', pushToken: 'TOK-dir' }, eco: { role: 'economo', notifichePrefs: { nuova_prenotazione: false } },
  segBase: { role: 'segreteriaSBase' }, pre: { role: 'presideAbm' }, segBloc: { role: 'segreteriaSBase', bloccato: true },
  segIpi: { role: 'segreteria' }, preIpi: { role: 'presideIpi' }, vice: { role: 'vicePresideIpi' }, ora: { role: 'oratorio' },
  tevt: { role: 'TEVT' }, segTevt: { role: 'segreteriaTevt' }, man: { role: 'manutentore' },
  assIpi: { role: 'assistenteAulaStudioIpi' }, assMedie: { role: 'assistenteAulaStudioMedie' },
  ins: { role: 'insegnante' }, stu: { role: 'studente', pushToken: 'TOK-stu' }, stu2: { role: 'studente' },
  extra: { role: 'utente', permessiSovrascritti: { puoApprovarePrenotazioni: true } },
};
const BASE = 'http://127.0.0.1:8086/api';
const AUTH = 'http://127.0.0.1:9099';
let ferma: () => void; let db: any; let auth: any;
const token: Record<string, string> = {};
const mail = (u: string) => `${u.toLowerCase()}@scuola.it`;

const entra = async (u: string) => (await (await fetch(`${AUTH}/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=x`, {
  method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: mail(u), password: 'prova-locale', returnSecureToken: true }),
})).json()).idToken as string;
const chiama = async (u: string | null, evento: string, id?: string, funzione = 'notifica', corpo?: any) => {
  const r = await fetch(`${BASE}/${funzione}`, { method: 'POST', headers: { 'Content-Type': 'application/json', ...(u ? { Authorization: `Bearer ${token[u] || u}` } : {}) }, body: JSON.stringify(corpo || { evento, id }) });
  return { stato: r.status, ...(await r.json()) };
};
const avvisati = async () => (await db.collection('notifiche').get()).docs.map((d: any) => d.data().utenteId).sort();
const metti = (percorso: string, dati: any) => db.doc(percorso).set(dati);

before(async () => {
  ferma = await avvia();
  db = (await import('firebase-admin/firestore')).getFirestore();
  auth = (await import('firebase-admin/auth')).getAuth();
  for (const u of [...Object.keys(RUOLI), 'nonver', 'senza']) {
    await auth.deleteUser(u).catch(() => {});
    await auth.createUser({ uid: u, email: mail(u), password: 'prova-locale', emailVerified: u !== 'nonver' });
    token[u] = await entra(u);
  }
});
after(() => ferma());
beforeEach(async () => {
  await fetch('http://127.0.0.1:8085/emulator/v1/projects/demo-gestione-aule/databases/(default)/documents', { method: 'DELETE' });
  pushRicevuti.length = 0;
  const b = db.batch();
  for (const [u, v] of Object.entries({ ...RUOLI, nonver: { role: 'studente' } })) b.set(db.doc(`users/${u}`), { nome: u, email: mail(u), dataNascita: '2000-01-01', ...v });
  for (const [k, n] of [['base', 'Primaria'], ['professionale', 'IPI'], ['tevt', 'TEVT'], ['comuni', 'Comuni']]) b.set(db.doc(`sezioni/${k}`), { nome: n, chiave: k });
  for (const [id, s] of [['aBase', 'Primaria'], ['aTevt', 'TEVT'], ['aCom', 'Comuni']]) b.set(db.doc(`aule/${id}`), { nome: id, sezione: s });
  b.set(db.doc('classi/2a'), { nome: '2A', tipo: 'ipi' });
  b.set(db.doc('aulaStudioAule/asIpi'), { nome: 'AS', tipoScuola: 'ipi' });
  await b.commit();
});
const pren = (aulaId: string, extra = {}) => ({ aulaId, aulaNome: aulaId, data: '2027-01-11', fasce: ['09:00-10:00'], utenteNome: 'Stu', utenteEmail: mail('stu'), stato: 'In attesa', ...extra });

test('nuova prenotazione: avvisa solo chi può approvarla, una volta sola', async () => {
  const casi: [string, any, string[]][] = [
    ['aBase', {}, ['dir', 'extra', 'pre', 'segBase']],
    ['aTevt', {}, ['dir', 'extra', 'segTevt', 'tevt']],
    ['aCom', {}, ['dir', 'extra', 'ora']],
    ['classe_2a', {}, ['dir', 'extra', 'preIpi', 'segIpi', 'vice']],
    ['classe_2a', { fasce: ['16:00-17:00'] }, ['dir', 'extra', 'segTevt', 'tevt']],
  ];
  for (const [i, [aula, extra, attesi]] of casi.entries()) {
    await metti(`prenotazioni/p${i}`, pren(aula, extra));
    const r = await chiama('stu', 'nuova_prenotazione', `p${i}`);
    assert.deepEqual([r.stato, r.inviati], [200, attesi.length], aula);
    assert.deepEqual(await avvisati(), attesi, aula);
    assert.equal((await chiama('stu', 'nuova_prenotazione', `p${i}`)).inviati, 0);
    const tutte = await db.collection('notifiche').get();
    await Promise.all(tutte.docs.map((d: any) => d.ref.delete()));
  }
  assert.equal(pushRicevuti.length, casi.length);
  assert.deepEqual([pushRicevuti[0].to, pushRicevuti[0].data.tipo], ['TOK-dir', 'nuova_richiesta']);
  assert.match(pushRicevuti[0].body, /Stu ha richiesto "aBase" per il 2027-01-11/);
});

test('esito della prenotazione: al richiedente, e solo da chi approva', async () => {
  await metti('prenotazioni/p', pren('aTevt', { stato: 'Approvata' }));
  for (const u of ['stu2', 'ins', 'man']) assert.equal((await chiama(u, 'esito_prenotazione', 'p')).stato, 403);
  assert.equal((await chiama('tevt', 'esito_prenotazione', 'p')).inviati, 1);
  assert.deepEqual(await avvisati(), ['stu']);
  assert.equal(pushRicevuti[0].to, 'TOK-stu');
});

test('manutenzione: nuova segnalazione e avanzamento', async () => {
  const uffici = ['dir', 'eco', 'man', 'ora', 'pre', 'preIpi', 'segBase', 'segIpi', 'vice'];
  await metti('manutenzione/m', { aulaNome: 'A', utenteNome: 'Stu', utenteEmail: mail('stu'), tipoGuasto: 'Luce', stato: 'Da risolvere' });
  assert.equal((await chiama('stu', 'nuova_segnalazione', 'm')).inviati, uffici.length);
  assert.deepEqual(await avvisati(), uffici);
  await metti('manutenzione/m', { aulaNome: 'A', utenteEmail: mail('stu'), stato: 'Risolto', tsRisoluzione: '2027' });
  assert.equal((await chiama('stu', 'stato_segnalazione', 'm')).stato, 403);
  assert.equal((await chiama('man', 'stato_segnalazione', 'm')).inviati, uffici.length - 1);
});

test('insegnanti: richiesta e conferma', async () => {
  assert.equal((await chiama('stu', 'richiesta_insegnante')).stato, 409);
  await db.doc('users/stu').update({ richiestaInsegnante: 'in attesa', richiestaInsegnanteIl: 'x' });
  await chiama('stu', 'richiesta_insegnante');
  assert.deepEqual(await avvisati(), ['dir', 'segBase', 'segIpi']);
  await db.doc('users/stu').update({ richiestaInsegnante: 'confermata' });
  assert.equal((await chiama('ins', 'esito_insegnante', 'stu')).stato, 403);
  assert.equal((await chiama('segIpi', 'esito_insegnante', 'stu')).inviati, 1);
});

test('Aula Studio: turni e promozione dalla lista d\'attesa', async () => {
  await metti('aulaStudioTurni/t', { insegnanteUid: 'ins', insegnanteNome: 'Ins', aulaId: 'asIpi', aulaNome: 'AS', data: '2027-01-11', fasce: ['15:00-16:00'], stato: 'in attesa' });
  assert.equal((await chiama('stu', 'richiesta_turno', 't')).stato, 403);
  await chiama('ins', 'richiesta_turno', 't');
  assert.deepEqual(await avvisati(), ['assIpi', 'dir', 'preIpi', 'segIpi', 'vice']);
  await db.doc('aulaStudioTurni/t').update({ stato: 'confermata' });
  assert.equal((await chiama('ins', 'esito_turno', 't')).stato, 403);
  assert.equal((await chiama('assIpi', 'esito_turno', 't')).inviati, 1);
  await metti('aulaStudioPrenotazioni/a', { utenteUid: 'stu', aulaNome: 'AS', data: '2027-01-11', fascia: '15:00-16:00', stato: 'In attesa' });
  assert.equal((await chiama('stu2', 'promozione_aula_studio', 'a')).stato, 409);
  await db.doc('aulaStudioPrenotazioni/a').update({ stato: 'Confermata' });
  assert.equal((await chiama('stu2', 'promozione_aula_studio', 'a')).inviati, 1);
  assert.equal((await chiama('stu2', 'promozione_aula_studio', 'a')).inviati, 0);
});

test('chi non ne ha diritto non avvisa nessuno', async () => {
  await metti('prenotazioni/p', pren('aBase'));
  assert.equal((await chiama(null, 'nuova_prenotazione', 'p')).stato, 401);
  assert.equal((await chiama('token-falso', 'nuova_prenotazione', 'p')).stato, 401);
  for (const u of ['stu2', 'nonver', 'senza', 'segBloc']) assert.equal((await chiama(u, 'nuova_prenotazione', 'p')).stato, 403, u);
  for (const e of ['altro', 'constructor', '__proto__']) assert.equal((await chiama('stu', e, 'p')).stato, 400, e);
  assert.equal((await chiama('stu', 'nuova_prenotazione', '../users/dir')).stato, 400);
  assert.equal((await chiama('stu', 'nuova_prenotazione', 'manca')).stato, 404);
  assert.deepEqual(await avvisati(), []);
  assert.equal((await fetch(`${BASE}/notifica`)).status, 200);
});

test('eliminazione utente: solo chi gestisce gli utenti', async () => {
  const elimina = (u: string, targetUid: string) => chiama(u, '', '', 'delete-user', { targetUid });
  assert.equal((await elimina('stu', 'stu2')).stato, 403);
  assert.equal((await elimina('segIpi', 'dir')).stato, 403);
  assert.equal((await elimina('segIpi', 'stu2')).stato, 200);
  assert.equal((await db.doc('users/stu2').get()).exists, false);
  await assert.rejects(auth.getUser('stu2'));
});
