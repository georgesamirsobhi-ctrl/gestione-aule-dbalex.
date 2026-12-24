// Prove delle regole di sicurezza sull'emulatore locale (progetto finto "demo-…", mai i dati veri).
import { assertFails, assertSucceeds, initializeTestEnvironment, type RulesTestEnvironment } from '@firebase/rules-unit-testing';
import { addDoc, collection, deleteDoc, doc, getDoc, getDocs, query, setDoc, updateDoc, where, writeBatch } from 'firebase/firestore';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { after, before, beforeEach, test } from 'node:test';

import {
  cancellaPrenotazioneAulaStudio, contaPalliniSemestre, creaPrenotazioneAulaStudio, ottieniBloccoAttivo, promuoviListaAttesaAula,
} from '../../src/components/aula-studio/aula-studio-data';
import { creaPrenotazioneAula, decidiPrenotazione } from '../../src/utils/prenotazioni-aule';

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
  for (const c of ['prenotazioni', 'manutenzione', 'aulaStudioPrenotazioni']) {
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
  await assertSucceeds(deleteDoc(doc(come('stu2'), 'prenotazioni', id2!)));
  const giornata = Array.from({ length: 14 }, (_, i) => `${String(8 + i).padStart(2, '0')}:00-${String(9 + i).padStart(2, '0')}:00`);
  assert.ok(await creaPrenotazioneAula(come('ins'), pren('ins', { fasce: giornata })));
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
