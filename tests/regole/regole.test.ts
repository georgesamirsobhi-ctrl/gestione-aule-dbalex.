// Prove delle regole di sicurezza sull'emulatore locale (progetto finto "demo-…", mai i dati veri).
import { assertFails, assertSucceeds, initializeTestEnvironment, type RulesTestEnvironment } from '@firebase/rules-unit-testing';
import { addDoc, collection, deleteDoc, doc, getDoc, getDocs, query, setDoc, updateDoc, where, writeBatch } from 'firebase/firestore';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { after, before, beforeEach, test } from 'node:test';

import {
  aggiungiManualmenteAulaStudio, allineaPostiAulaStudio, cancellaPrenotazioneAulaStudio, contaPalliniSemestre, creaPrenotazioneAulaStudio, ottieniBloccoAttivo, posizioneListaAttesa, promuoviListaAttesaAula, trovaConflittoStessaFascia,
} from '../../src/components/aula-studio/aula-studio-data';
import { allineaOccupazione, creaBlocchiAula, creaPrenotazioneAula, decidiPrenotazione, eliminaPrenotazioni } from '../../src/utils/prenotazioni-aule';

let env: RulesTestEnvironment;
const UTENTI: Record<string, any> = {
  dir: { role: 'gestore' }, seg: { role: 'segreteria' }, eco: { role: 'economo' }, man: { role: 'manutentore' },
  ins: { role: 'insegnante' }, tevt: { role: 'TEVT' },
  stu: { role: 'studente', profiloCompleto: true, aulaStudioClasse: '2A', aulaStudioNumeroRegistro: '05' },
  stu2: { role: 'studente', profiloCompleto: true, aulaStudioClasse: '2B', aulaStudioNumeroRegistro: '7' },
  stu3: { role: 'studente', profiloCompleto: true, aulaStudioClasse: '2C', aulaStudioNumeroRegistro: 'x' },
  bloc: { role: 'studente', bloccato: true },
  segNo: { role: 'segreteria', permessiSovrascritti: { puoGestireUtenti: false, puoModificareProfili: false, puoGestireBlocchi: false, puoGestireAule: false } },
  stuSi: { role: 'studente', permessiSovrascritti: { puoGestireClassi: true } },
  soloBlocchi: { role: 'utente', permessiSovrascritti: { puoGestireBlocchi: true } },
  ass: { role: 'assistenteAulaStudioIpi' }, pre: { role: 'presideAbm' },
  vede: { role: 'utente', permessiSovrascritti: { puoVedereProfili: true } },
  segNo2: { role: 'segreteria', permessiSovrascritti: { puoGestireUtenti: false, puoModificareProfili: false, puoGestireBlocchi: false, puoVedereProfili: false, puoEsportareUtentiPrenotazioni: false, puoConfermareInsegnanti: false, puoGestireAulaStudio: false } },
  creato: { role: 'studente', creatoDaGestore: true },
};
const mail = (u: string) => `${u}@scuola.it`;
const come = (u: string, verificata = true, email = mail(u)) => env.authenticatedContext(u, { email, email_verified: verificata }).firestore() as any;
const dati = async (f: (db: any) => Promise<any>) => { let r: any; await env.withSecurityRulesDisabled(async (c) => { r = await f(c.firestore()); }); return r; };

before(async () => {
  env = await initializeTestEnvironment({ projectId: 'demo-gestione-aule', firestore: { rules: readFileSync('firestore.rules', 'utf8') } });
});
after(() => env.cleanup());
beforeEach(async () => {
  await env.clearFirestore();
  await dati(async (db) => {
    const b = writeBatch(db);
    for (const [u, v] of Object.entries(UTENTI)) b.set(doc(db, 'users', u), { nome: u, email: mail(u), ...v });
    b.set(doc(db, 'aulaStudioConfig', 'as'), { posti: 1 });
    b.set(doc(db, 'notifiche', 'n1'), { utenteId: 'stu', titolo: 'a', corpo: 'b', letta: false });
    b.set(doc(db, 'aulaStudioSanzioni', 's1'), { chiaveStudente: '2A#5', semestre: 'S' });
    b.set(doc(db, 'aulaStudioBlocchi', 'b1'), { chiaveStudente: '2B#7', bloccatoFino: '2999-01-01' });
    await b.commit();
  });
});

const pren = (u: string, extra = {}) => ({ aulaId: 'a1', aulaNome: 'A', data: '2027-01-11', fasce: ['08:00-09:00'], utenteEmail: mail(u), stato: 'In attesa', ...extra });
const studente = (u: string, chiave: string) => ({ nome: u, cognome: '', numero: '1', classe: 'c', chiaveStudente: chiave, utenteUid: u, utenteEmail: mail(u) });

test('un estraneo non legge i dati della scuola', async () => {
  for (const c of ['occupazione', 'aulaStudioPosti']) {
    await assertFails(getDocs(collection(come('estraneo'), c)));
    await assertFails(getDocs(collection(come('stu', false), c)));
    await assertFails(getDocs(collection(come('bloc'), c)));
    await assertSucceeds(getDocs(collection(come('stu'), c)));
    await assertSucceeds(getDocs(collection(come('creato', false), c)));
  }
  await assertSucceeds(getDoc(doc(come('stu', false), 'users', 'stu')));
  await assertFails(getDocs(collection(come('dir'), 'collezioneSconosciuta')));
});

test('i dati degli altri utenti li legge solo chi li gestisce', async () => {
  const tutti = (u: string, verificata = true) => getDocs(collection(come(u, verificata), 'users'));
  const insegnanti = (u: string) => getDocs(query(collection(come(u), 'users'), where('role', '==', 'insegnante')));
  for (const u of ['stu', 'ins', 'tevt', 'man', 'ass', 'creato', 'segNo2', 'bloc', 'estraneo']) {
    await assertFails(tutti(u));
    if (u !== 'stu2') await assertFails(getDoc(doc(come(u), 'users', 'stu2')));
    await assertFails(getDocs(query(collection(come(u), 'users'), where('email', '==', mail('dir')))));
  }
  for (const u of ['stu', 'ins', 'tevt', 'man', 'ass', 'seg']) await assertSucceeds(getDoc(doc(come(u), 'users', u)));
  for (const u of ['dir', 'eco', 'seg', 'pre', 'vede', 'soloBlocchi']) await assertSucceeds(tutti(u));
  await assertFails(tutti('seg', false));
  for (const u of ['stu', 'tevt', 'man']) await assertFails(insegnanti(u));
  assert.equal((await insegnanti('ass')).size, 1);
});

test('registrazione: solo come utente e solo dai domini ammessi', async () => {
  const nuovo = (role = 'utente') => ({ nome: 'n', email: 'n@fuori.it', role, rolePersonalizzato: null, dataScadenza: null });
  await assertFails(setDoc(doc(come('n', false, 'n@fuori.it'), 'users', 'n'), nuovo('gestore')));
  await dati((db) => setDoc(doc(db, 'configurazione', 'dominiConsentiti'), { domini: ['scuola.it'] }));
  await assertFails(setDoc(doc(come('n', false, 'n@fuori.it'), 'users', 'n'), nuovo()));
  await assertSucceeds(setDoc(doc(come('m', false), 'users', 'm'), { ...nuovo(), email: mail('m') }));
  await dati((db) => setDoc(doc(db, 'configurazione', 'dominiConsentiti'), { domini: [] }));
  await assertSucceeds(setDoc(doc(come('n', false, 'n@fuori.it'), 'users', 'n'), nuovo()));
});

test('ruoli: solo il Direttore nomina o tocca un Direttore', async () => {
  await assertFails(updateDoc(doc(come('seg'), 'users', 'stu'), { role: 'gestore' }));
  await assertFails(updateDoc(doc(come('seg'), 'users', 'seg'), { role: 'gestore' }));
  await assertFails(updateDoc(doc(come('seg'), 'users', 'seg'), { role: 'economo' }));
  await assertFails(updateDoc(doc(come('eco'), 'users', 'dir'), { bloccato: true }));
  await assertFails(deleteDoc(doc(come('seg'), 'users', 'dir')));
  await assertFails(setDoc(doc(come('seg'), 'users', 'x'), { role: 'gestore', email: 'x' }));
  await assertFails(updateDoc(doc(come('seg'), 'users', 'stu'), { permessiSovrascritti: { puoGestireUtenti: true } }));
  await assertFails(updateDoc(doc(come('stu'), 'users', 'stu'), { role: 'insegnante' }));
  await assertSucceeds(updateDoc(doc(come('seg'), 'users', 'stu'), { role: 'insegnante' }));
  await assertSucceeds(updateDoc(doc(come('seg'), 'users', 'stu2'), { bloccato: true, nome: 'z' }));
  await assertSucceeds(updateDoc(doc(come('seg'), 'users', 'seg'), { pushToken: 't', 'notifichePrefs.x': true }));
  await assertSucceeds(setDoc(doc(come('seg'), 'users', 'x'), { role: 'studente', email: 'x', creatoDaGestore: true }));
  await assertSucceeds(updateDoc(doc(come('dir'), 'users', 'stu'), { role: 'gestore' }));
  await assertSucceeds(updateDoc(doc(come('dir'), 'users', 'seg'), { permessiSovrascritti: { puoGestireUtenti: false } }));
});

test('aggiornamenti di tutti i giorni', async () => {
  for (const u of ['stu', 'ins', 'seg', 'eco', 'dir', 'tevt', 'man']) {
    await assertSucceeds(updateDoc(doc(come(u), 'users', u), { pushToken: 't', emailVerified: true, 'notifichePrefs.x': false }));
    await assertSucceeds(updateDoc(doc(come(u), 'users', u), { aulaStudioClasse: '2A', aulaStudioProfiloCompletato: true }));
  }
  for (const u of ['seg', 'eco', 'dir']) {
    await assertSucceeds(updateDoc(doc(come(u), 'users', 'stu'), { nome: u, annoScolastico: u, classe: u, dataNascita: u, dataScadenza: '2999-01-01' }));
  }
  await assertSucceeds(updateDoc(doc(come('soloBlocchi'), 'users', 'stu'), { bloccato: true }));
  await assertFails(updateDoc(doc(come('soloBlocchi'), 'users', 'stu2'), { role: 'segreteria' }));
  await assertFails(updateDoc(doc(come('soloBlocchi'), 'users', 'soloBlocchi'), { role: 'segreteria' }));
});

test('un permesso tolto o dato al singolo utente vale davvero', async () => {
  await assertFails(updateDoc(doc(come('segNo'), 'users', 'stu'), { nome: 'q' }));
  await assertFails(addDoc(collection(come('segNo'), 'aule'), { nome: 'q' }));
  await assertSucceeds(addDoc(collection(come('seg'), 'aule'), { nome: 'q' }));
  await assertSucceeds(addDoc(collection(come('stuSi'), 'classi'), { nome: 'q' }));
  await assertFails(addDoc(collection(come('stu'), 'classi'), { nome: 'q' }));
});

test('profilo: scelta studente e richiesta insegnante', async () => {
  await dati((db) => setDoc(doc(db, 'users', 'nuovo'), { role: 'utente', email: mail('nuovo'), profiloCompleto: false }));
  await assertSucceeds(updateDoc(doc(come('nuovo'), 'users', 'nuovo'), { richiestaInsegnante: 'in attesa', profiloCompleto: true }));
  await assertSucceeds(updateDoc(doc(come('seg'), 'users', 'nuovo'), { role: 'insegnante', richiestaInsegnante: 'confermata' }));
});

test('notifiche: ognuno solo le proprie', async () => {
  await assertSucceeds(getDocs(query(collection(come('stu'), 'notifiche'), where('utenteId', '==', 'stu'))));
  await assertFails(getDocs(collection(come('stu'), 'notifiche')));
  await assertFails(getDoc(doc(come('stu2'), 'notifiche', 'n1')));
  await assertSucceeds(updateDoc(doc(come('stu'), 'notifiche', 'n1'), { letta: true }));
  const nuova = { utenteId: 'stu2', titolo: 'a', corpo: 'b', letta: false, createdAt: 'x' };
  for (const u of ['stu', 'ins', 'tevt', 'man', 'ass']) await assertFails(addDoc(collection(come(u), 'notifiche'), nuova));
  await assertSucceeds(addDoc(collection(come('seg'), 'notifiche'), nuova));
});

test('manutenzione: solo a proprio nome', async () => {
  await assertSucceeds(addDoc(collection(come('stu'), 'manutenzione'), { utenteEmail: mail('stu'), stato: 'Da risolvere' }));
  await assertFails(addDoc(collection(come('stu'), 'manutenzione'), { utenteEmail: mail('ins'), stato: 'Da risolvere' }));
});

test('due persone nello stesso istante: passa una sola prenotazione', async () => {
  const chi = ['stu', 'stu2', 'ins', 'tevt', 'man'];
  const esiti = await Promise.all(chi.map((u) => creaPrenotazioneAula(come(u), pren(u))));
  assert.equal(esiti.filter(Boolean).length, 1);
  assert.equal((await dati((db) => getDocs(collection(db, 'prenotazioni')))).size, 1);
});

test('la fascia torna libera se la prenotazione è rifiutata o cancellata', async () => {
  const id = await creaPrenotazioneAula(come('stu'), pren('stu'));
  assert.ok(id);
  assert.equal(await creaPrenotazioneAula(come('stu2'), pren('stu2', { fasce: ['08:30-09:30'] })), null);
  assert.equal(await decidiPrenotazione(come('seg'), { ...pren('stu'), id: id! }, 'Rifiutata'), 'ok');
  const id2 = await creaPrenotazioneAula(come('stu2'), pren('stu2'));
  assert.ok(id2);
  await assertFails(eliminaPrenotazioni(come('stu'), [id2!], false));
  await assertSucceeds(eliminaPrenotazioni(come('stu2'), [id2!], false));
  const giornata = Array.from({ length: 14 }, (_, i) => `${String(8 + i).padStart(2, '0')}:00-${String(9 + i).padStart(2, '0')}:00`);
  assert.ok(await creaPrenotazioneAula(come('ins'), pren('ins', { fasce: giornata })));
});

const tutti = (u: string, c: string) => getDocs(collection(come(u), c));
const proprie = async (u: string, c: string) => (await getDocs(query(collection(come(u), c), where('utenteEmail', '==', mail(u))))).size;

test('nome ed email di chi prenota: solo a chi gestisce e al diretto interessato', async () => {
  const id = (await creaPrenotazioneAula(come('stu'), pren('stu', { utenteNome: 'Mario', motivo: 'privato', partecipanti: ['Luca'], sezione: 'S' })))!;
  for (const u of ['stu2', 'ins', 'man', 'ass', 'creato']) {
    await assertFails(tutti(u, 'prenotazioni'));
    await assertFails(getDoc(doc(come(u), 'prenotazioni', id)));
    await assertFails(getDocs(query(collection(come(u), 'prenotazioni'), where('aulaId', '==', 'a1'), where('data', '==', '2027-01-11'))));
    const viste = (await tutti(u, 'occupazione')).docs.map((d: any) => d.data());
    assert.deepEqual(viste, [{ aulaId: 'a1', aulaNome: 'A', sezione: 'S', data: '2027-01-11', fasce: ['08:00-09:00'], stato: 'In attesa' }]);
  }
  for (const u of ['dir', 'eco', 'seg', 'tevt', 'pre']) assert.equal((await tutti(u, 'prenotazioni')).size, 1);
  assert.equal(await proprie('stu', 'prenotazioni'), 1);
  assert.equal(await proprie('ins', 'prenotazioni'), 0);
});

test('nome ed email di chi segnala un guasto: solo alla manutenzione e al diretto interessato', async () => {
  await addDoc(collection(come('stu'), 'manutenzione'), { utenteEmail: mail('stu'), utenteNome: 'Mario', stato: 'Da risolvere' });
  for (const u of ['stu2', 'ins', 'tevt', 'ass', 'seg', 'pre']) {
    await assertFails(tutti(u, 'manutenzione'));
    assert.equal(await proprie(u, 'manutenzione'), 0);
  }
  for (const u of ['dir', 'eco', 'man']) assert.equal((await tutti(u, 'manutenzione')).size, 1);
  assert.equal(await proprie('stu', 'manutenzione'), 1);
});

test('orari occupati: seguono le prenotazioni e non si possono falsificare', async () => {
  const occ = (id: string) => dati((db) => getDoc(doc(db, 'occupazione', id)));
  const id = (await creaPrenotazioneAula(come('stu'), pren('stu')))!;
  const pubblici = { aulaId: 'a1', aulaNome: 'A', sezione: null, data: '2027-01-11', fasce: ['08:00-09:00'], stato: 'In attesa' };
  await assertFails(setDoc(doc(come('stu2'), 'occupazione', 'falsa'), pubblici));
  await assertFails(updateDoc(doc(come('stu2'), 'occupazione', id), { stato: 'Rifiutata' }));
  await assertFails(updateDoc(doc(come('stu'), 'occupazione', id), { stato: 'Rifiutata' }));
  await assertFails(deleteDoc(doc(come('stu'), 'occupazione', id)));
  await assertFails(deleteDoc(doc(come('stu'), 'prenotazioni', id)));
  await assertFails(setDoc(doc(come('seg'), 'occupazione', id), { ...pubblici, utenteNome: 'Mario' }));
  await assertFails(addDoc(collection(come('stu'), 'prenotazioni'), pren('stu', { data: '2027-02-01' })));
  assert.equal(await decidiPrenotazione(come('seg'), { ...pren('stu'), id }, 'Approvata'), 'ok');
  assert.equal((await occ(id)).data().stato, 'Approvata');
  // Molte prenotazioni ripetute, cancellate insieme da chi le ha fatte.
  const ids = [id];
  for (let g = 1; g <= 18; g++) ids.push((await creaPrenotazioneAula(come('stu'), pren('stu', { data: `2027-03-${String(g).padStart(2, '0')}` })))!);
  await assertSucceeds(eliminaPrenotazioni(come('stu'), ids, false));
  assert.equal((await tutti('dir', 'prenotazioni')).size + (await tutti('stu2', 'occupazione')).size, 0);
});

test('blocchi e riallineamento degli orari occupati', async () => {
  const blocchi = Array.from({ length: 28 }, (_, i) => pren('seg', { data: `2027-02-${String(i + 1).padStart(2, '0')}`, stato: 'Approvata', bloccoGestore: true }));
  await assertFails(creaBlocchiAula(come('stu'), [pren('stu', { stato: 'Approvata', bloccoGestore: true })]));
  await assertSucceeds(creaBlocchiAula(come('seg'), blocchi));
  assert.equal(await creaPrenotazioneAula(come('stu'), pren('stu', { data: '2027-02-05' })), null);
  assert.equal(await allineaOccupazione(come('seg'), '2027-01-01'), 0);
  await dati(async (db) => {
    await setDoc(doc(db, 'prenotazioni', 'vecchia'), pren('stu2', { stato: 'Approvata' }));
    await setDoc(doc(db, 'occupazione', 'fantasma'), { aulaId: 'a1', data: '2027-01-12', fasce: ['08:00-09:00'], stato: 'Approvata' });
  });
  assert.equal(await allineaOccupazione(come('tevt'), '2027-01-01'), 2);
  assert.equal(await creaPrenotazioneAula(come('stu'), pren('stu')), null);
  assert.ok(await creaPrenotazioneAula(come('stu'), pren('stu', { data: '2027-01-12' })));
  const tutteSeg = (await tutti('seg', 'prenotazioni')).docs.map((d: any) => d.id);
  await assertSucceeds(eliminaPrenotazioni(come('seg'), tutteSeg, true));
  assert.equal((await tutti('stu', 'occupazione')).size, 0);
});

test('approvazione: niente doppioni, niente autoapprovazione', async () => {
  await assertFails(creaPrenotazioneAula(come('stu'), pren('stu', { stato: 'Approvata' })));
  await assertFails(creaPrenotazioneAula(come('stu'), pren('stu2')));
  await dati(async (db) => {
    await setDoc(doc(db, 'prenotazioni', 'p1'), pren('stu', { stato: 'Approvata' }));
    await setDoc(doc(db, 'prenotazioni', 'p2'), pren('stu2'));
  });
  assert.equal(await decidiPrenotazione(come('seg'), { ...pren('stu2'), id: 'p2' }, 'Approvata'), 'conflitto');
  assert.equal(await decidiPrenotazione(come('seg'), { ...pren('stu2'), id: 'p2' }, 'Rifiutata'), 'ok');
  assert.equal(await decidiPrenotazione(come('seg'), { ...pren('stu2'), id: 'p2' }, 'Approvata'), 'conflitto');
  await assertFails(updateDoc(doc(come('stu'), 'prenotazioni', 'p2'), { stato: 'Approvata' }));
  assert.ok(await creaPrenotazioneAula(come('dir'), pren('dir', { stato: 'Approvata', data: '2027-01-12' })));
});

test('Aula Studio: posti, lista d\'attesa e cancellazione', async () => {
  const crea = (u: string) => creaPrenotazioneAulaStudio(come(u), 'as', 'AS', '2999-01-11', '15:00-16:00', studente(u, u) as any, 1);
  const a = await crea('stu');
  const b = await crea('stu2');
  assert.deepEqual([a.stato, b.stato], ['Confermata', 'In attesa']);
  // Nessuno si conferma da solo, né creando né modificando.
  await assertFails(updateDoc(doc(come('stu2'), 'aulaStudioPrenotazioni', b.id), { stato: 'Confermata' }));
  await assertFails(addDoc(collection(come('stu3'), 'aulaStudioPrenotazioni'), {
    aulaId: 'as', data: '2999-01-11', fascia: '15:00-16:00', ...studente('stu3', 'z'), stato: 'Confermata', statoPresenza: 'Non verificato', prenotazioneManuale: false,
  }));
  await assertFails(updateDoc(doc(come('stu2'), 'aulaStudioContatori', 'as__2999-01-11__15:00-16:00'), { confermate: -5 }));
  await assertFails(deleteDoc(doc(come('stu2'), 'aulaStudioContatori', 'as__2999-01-11__15:00-16:00')));
  const promosso = await cancellaPrenotazioneAulaStudio(come('stu'), a.id);
  assert.equal(promosso?.id, b.id);
  assert.equal(await cancellaPrenotazioneAulaStudio(come('stu2'), b.id), null);
  const cont = await dati((db) => getDoc(doc(db, 'aulaStudioContatori', 'as__2999-01-11__15:00-16:00')));
  assert.equal(cont.data().confermate, 0);
});

test('Aula Studio: i nomi li vedono solo l\'appello e chi ha prenotato', async () => {
  const P = 'aulaStudioPrenotazioni';
  const crea = (u: string) => creaPrenotazioneAulaStudio(come(u), 'as', 'AS', '2999-01-11', '15:00-16:00', studente(u, '2B#7') as any, 1);
  const [a, b, c] = [await crea('stu'), await crea('stu2'), await crea('stu3')];
  await dati((db) => setDoc(doc(db, 'aulaStudioTurni', 't1'), { insegnanteUid: 'ins', insegnanteNome: 'I', insegnanteEmail: 'i', stato: 'in attesa' }));
  for (const u of ['stu', 'stu2', 'creato', 'man', 'bloc', 'estraneo']) {
    await assertFails(getDocs(collection(come(u), P)));
    await assertFails(getDocs(query(collection(come(u), P), where('aulaId', '==', 'as'), where('data', '==', '2999-01-11'))));
    await assertFails(getDoc(doc(come(u), P, c.id)));
    await assertFails(getDocs(collection(come(u), 'aulaStudioTurni')));
  }
  // Cambiarsi classe e numero nel profilo non apre le prenotazioni di un compagno.
  await assertSucceeds(updateDoc(doc(come('stu'), 'users', 'stu'), { aulaStudioClasse: '2B', aulaStudioNumeroRegistro: '7', aulaStudioProfiloCompletato: true }));
  await assertFails(getDocs(query(collection(come('stu'), P), where('chiaveStudente', '==', '2B#7'))));
  for (const u of ['ins', 'ass', 'seg', 'dir']) {
    assert.equal((await getDocs(collection(come(u), P))).size, 3);
    await assertSucceeds(getDocs(collection(come(u), 'aulaStudioTurni')));
  }
  assert.equal((await getDocs(query(collection(come('stu'), P), where('utenteUid', '==', 'stu')))).size, 1);
  assert.equal(await trovaConflittoStessaFascia(come('stu'), 'stu', '2999-01-11', ['15:00-16:00']), '15:00-16:00');
  assert.equal(await trovaConflittoStessaFascia(come('stu'), 'stu', '2999-01-11', ['16:00-17:00']), null);

  // Quello che leggono tutti non contiene nomi, e la posizione in lista resta giusta.
  const posti = await getDocs(collection(come('creato'), 'aulaStudioPosti'));
  assert.equal(posti.size, 3);
  posti.forEach((x) => assert.deepEqual(Object.keys(x.data()).sort(), ['aulaId', 'data', 'fascia', 'stato', 'timestampCreazione']));
  const p = { aulaId: 'as', data: '2999-01-11', fascia: '15:00-16:00' };
  assert.deepEqual([await posizioneListaAttesa(come('stu2'), { ...p, id: b.id }), await posizioneListaAttesa(come('stu3'), { ...p, id: c.id })], [1, 2]);

  // I posti non si falsificano, e non si prenota né si cancella senza aggiornarli.
  const posto = (u: string, id: string) => doc(come(u), 'aulaStudioPosti', id);
  await assertFails(deleteDoc(posto('stu2', a.id)));
  await assertFails(updateDoc(posto('stu2', b.id), { stato: 'Confermata' }));
  await assertFails(updateDoc(posto('stu2', b.id), { timestampCreazione: 1 }));
  await assertFails(updateDoc(posto('stu2', b.id), { nome: 'x' }));
  await assertFails(setDoc(posto('stu2', 'finto'), { ...p, stato: 'Confermata', timestampCreazione: 1 }));
  await assertFails(deleteDoc(doc(come('stu2'), P, b.id)));
  await assertFails(addDoc(collection(come('stu'), P), { ...p, ...studente('stu', 'z'), stato: 'In attesa', statoPresenza: 'Non verificato', prenotazioneManuale: false }));

  // Chi cancella fa entrare il primo in lista senza sapere chi è.
  const promossa = await cancellaPrenotazioneAulaStudio(come('stu'), a.id);
  assert.deepEqual(promossa, { id: b.id, aulaNome: 'AS', data: '2999-01-11', fascia: '15:00-16:00' });
  assert.equal((await getDoc(posto('stu', b.id))).data()!.stato, 'Confermata');
  assert.equal((await getDoc(posto('stu', a.id))).exists(), false);
  // L'insegnante all'appello può aggiungere e togliere.
  const m = await aggiungiManualmenteAulaStudio(come('ins'), 'as', 'AS', '2999-01-11', '15:00-16:00', { ...studente('x', 'x'), utenteUid: null, utenteEmail: null } as any);
  assert.ok((await getDoc(posto('stu', m))).exists());
  assert.equal((await cancellaPrenotazioneAulaStudio(come('ins'), b.id))?.id, c.id);
});

test('Aula Studio: chi gestisce rimette a posto i posti senza toccare le prenotazioni', async () => {
  const una = { aulaId: 'as', aulaNome: 'AS', data: '2999-01-11', fascia: '15:00-16:00', ...studente('stu', '2A#5'), stato: 'Confermata', timestampCreazione: 5 };
  await dati(async (db) => {
    await setDoc(doc(db, 'aulaStudioPrenotazioni', 'vecchia'), una);
    await setDoc(doc(db, 'aulaStudioPrenotazioni', 'senzaOra'), (({ timestampCreazione, ...resto }) => resto)(una));
    await setDoc(doc(db, 'aulaStudioPosti', 'orfano'), { aulaId: 'as', data: '2999-01-11', fascia: '15:00-16:00', stato: 'Confermata', timestampCreazione: 1 });
  });
  await assertFails(allineaPostiAulaStudio(come('stu'), '2026-01-01'));
  assert.equal(await allineaPostiAulaStudio(come('ins'), '2026-01-01'), 3);
  assert.equal(await allineaPostiAulaStudio(come('seg'), '2026-01-01'), 0);
  assert.deepEqual((await getDocs(collection(come('stu'), 'aulaStudioPosti'))).docs.map((x) => x.id).sort(), ['senzaOra', 'vecchia']);
  assert.deepEqual((await dati((db) => getDoc(doc(db, 'aulaStudioPrenotazioni', 'vecchia')))).data(), una);
});

test('classe e numero: lo studente li scrive una volta sola, poi li corregge chi gestisce i profili', async () => {
  const mio = (d: any) => updateDoc(doc(come('stu'), 'users', 'stu'), d);
  await dati((db) => updateDoc(doc(db, 'users', 'stu'), { profiloCompleto: false, classe: null }));
  // Prima volta: le due scritture della schermata "Completa il profilo".
  await assertFails(mio({ aulaStudioClasse: '2B', aulaStudioNumeroRegistro: '7' })); // senza chiudere il profilo sarebbe ripetibile
  await assertSucceeds(mio({ role: 'studente', annoScolastico: '2026-2027', dataNascita: '2010-01-01', classe: '2A', richiestaInsegnante: null, profiloCompleto: true }));
  await assertSucceeds(mio({ aulaStudioTipoScuola: 'ipi', aulaStudioClasse: '2A', aulaStudioNumeroRegistro: '5', aulaStudioProfiloCompletato: true }));
  // Poi basta, nemmeno riaprendo il profilo.
  for (const d of [{ aulaStudioClasse: '2B' }, { aulaStudioNumeroRegistro: '7' }, { aulaStudioTipoScuola: 'medie' }, { classe: '2B' }, { profiloCompleto: false },
    { aulaStudioProfiloCompletato: false }, { aulaStudioProfiloCompletato: false, aulaStudioClasse: '2B', aulaStudioNumeroRegistro: '7' }, { aulaStudioClasse: '2B', pushToken: 'x' }]) await assertFails(mio(d));
  await assertFails(contaPalliniSemestre(come('stu'), '2B#7', 'S'));
  assert.equal(await contaPalliniSemestre(come('stu'), '2A#5', 'S'), 1);
  // Il resto del profilo si aggiorna come prima.
  await assertSucceeds(mio({ pushToken: 't', emailVerified: true, 'notifichePrefs.x': false }));
  for (const u of ['seg', 'dir', 'eco']) await assertSucceeds(updateDoc(doc(come(u), 'users', 'stu'), { classe: '2B', aulaStudioClasse: '2B', aulaStudioNumeroRegistro: '7', aulaStudioTipoScuola: 'ipi' }));
  for (const u of ['stu2', 'ins', 'ass']) await assertFails(updateDoc(doc(come(u), 'users', 'stu'), { aulaStudioClasse: '2A' }));
});

test('Aula Studio: aumento e riduzione dei posti', async () => {
  const crea = (u: string, posti: number) => creaPrenotazioneAulaStudio(come(u), 'as', 'AS', '2999-01-11', '15:00-16:00', studente(u, u) as any, posti);
  const a = await crea('stu', 1);
  await crea('stu2', 1);
  await crea('stu3', 1);
  await assertSucceeds(setDoc(doc(come('seg'), 'aulaStudioConfig', 'as'), { posti: 2 }));
  assert.equal((await promuoviListaAttesaAula(come('seg'), 'as', 2)).length, 1);
  await assertSucceeds(setDoc(doc(come('seg'), 'aulaStudioConfig', 'as'), { posti: 1 }));
  // Due confermati per un posto: chi cancella deve riuscirci, senza promuovere nessuno.
  assert.equal(await cancellaPrenotazioneAulaStudio(come('stu'), a.id), null);
});

test('pallini e blocchi: lo studente vede solo i propri', async () => {
  assert.equal(await contaPalliniSemestre(come('stu'), '2A#5', 'S'), 1);
  assert.equal((await ottieniBloccoAttivo(come('stu2'), '2B#7', '2027-01-01'))?.id, 'b1');
  assert.equal(await contaPalliniSemestre(come('stu3'), '2C#x', 'S'), 0);
  await assertFails(contaPalliniSemestre(come('stu2'), '2A#5', 'S'));
  await assertFails(getDocs(collection(come('stu'), 'aulaStudioSanzioni')));
  await assertSucceeds(getDocs(collection(come('ins'), 'aulaStudioSanzioni')));
  await assertSucceeds(getDocs(collection(come('seg'), 'aulaStudioBlocchi')));
});
