// Riempie gli emulatori locali con dati finti per guardare l'app. Non può toccare i dati veri:
// scrive solo su 127.0.0.1. Uso: npx tsx tests/strumenti/dati-finti.ts
const P = 'demo-gestione-aule';
const AUTH = 'http://127.0.0.1:9099';
const DB = `http://127.0.0.1:8085/v1/projects/${P}/databases/(default)/documents`;
const h = { 'Content-Type': 'application/json', Authorization: 'Bearer owner' };
const v = (x: any): any =>
  x === null ? { nullValue: null } : typeof x === 'boolean' ? { booleanValue: x } : typeof x === 'number' ? { integerValue: x }
  : Array.isArray(x) ? { arrayValue: { values: x.map(v) } } : typeof x === 'object' ? { mapValue: { fields: campi(x) } } : { stringValue: x };
const campi = (o: any) => Object.fromEntries(Object.entries(o).map(([k, x]) => [k, v(x)]));
const metti = async (percorso: string, dati: any) => {
  const r = await fetch(`${DB}/${percorso}`, { method: 'PATCH', headers: h, body: JSON.stringify({ fields: campi(dati) }) });
  if (!r.ok) throw new Error(percorso + (await r.text()));
};
const giorno = (n: number) => { const d = new Date(); d.setDate(d.getDate() + n); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };

async function main() {
  for (const [uid, role, nome] of [['direttore', 'gestore', 'Direttore Prova'], ['studente', 'studente', 'Studente Prova'], ['studente2', 'studente', 'Compagno Prova'], ['segreteria', 'segreteria', 'Segreteria Prova'],
    ['insegnante', 'insegnante', 'Insegnante Prova'], ['manutentore', 'manutentore', 'Manutentore Prova'], ['tevt', 'TEVT', 'Tevt Prova'],
    ['assistente', 'assistenteAulaStudioIpi', 'Assistente Prova'], ['preside', 'presideAbm', 'Preside Prova'], ['nuovo', 'utente', 'Nuovo Prova']]) {
    const r = await fetch(`${AUTH}/identitytoolkit.googleapis.com/v1/projects/demo-gestione-aule/accounts`, { method: 'POST', headers: h, body: JSON.stringify({ localId: uid, email: `${uid}@prova.test`, password: 'prova-locale', emailVerified: true }) });
    if (!r.ok && !(await r.text()).includes('DUPLICATE')) throw new Error('auth');
    await metti(`users/${uid}`, { nome, email: `${uid}@prova.test`, role, profiloCompleto: uid !== 'nuovo', createdAt: new Date().toISOString(), aulaStudioProfiloCompletato: true, aulaStudioTipoScuola: 'ipi', aulaStudioClasse: '2A', aulaStudioNumeroRegistro: uid === 'studente2' ? '6' : '5', aulaStudioNomeStudente: nome, aulaStudioCognomeStudente: 'P', notifichePrefs: {} });
  }
  const sez = [['Scuola Base', 'base'], ['Scuola Professionale', 'professionale'], ['TEVT', 'tevt'], ['Comuni', 'comuni']];
  for (let i = 0; i < 4; i++) await metti(`sezioni/s${i}`, { nome: sez[i][0], chiave: sez[i][1], ordine: i });
  await metti('sezioni/s4', { nome: 'Aula Studio', nomeAr: 'قاعة الدراسة', speciale: 'aulaStudio', ordine: 4 });
  const aule = ['Aula Magna', 'Laboratorio 1', 'Officina', 'Sala Consiliare', 'Sala Polifunzionale', 'Laboratorio Informatica', 'Teatro', 'Palestra'];
  for (let i = 0; i < aule.length; i++) await metti(`aule/a${i}`, { nome: aule[i], capienza: '30', sezione: sez[i % 4][0], ordine: i });
  for (const [i, n] of ['1A', '2A', '3B'].entries()) await metti(`classi/c${i}`, { nome: n, tipo: 'ipi', ordine: i });
  await metti('allowed_domains/d', { domain: 'prova.test' });
  const base = { motivo: 'Riunione', classe: '', partecipanti: [], insegnanteRiferimento: '', studenteIPI: null };
  await metti('prenotazioni/p1', { ...base, aulaId: 'a0', aulaNome: aule[0], sezione: sez[0][0], data: giorno(1), fasce: ['09:00-10:00'], utenteNome: 'Studente Prova', utenteEmail: 'studente@prova.test', stato: 'In attesa' });
  await metti('prenotazioni/p2', { ...base, aulaId: 'a3', aulaNome: aule[3], sezione: sez[3][0], data: giorno(2), fasce: ['10:00-11:00', '11:00-12:00'], utenteNome: 'Studente Prova', utenteEmail: 'studente@prova.test', stato: 'Approvata' });
  // Aula Studio: un posto solo (per vedere la lista d'attesa) e un insegnante di turno oggi.
  await metti('aulaStudioAule/ipi', { nome: 'Aula Studio IPI', nomeAr: 'قاعة الدراسة', tipoScuola: 'ipi', ordine: 0 });
  await metti('aulaStudioConfig/ipi', { posti: 1, fasce: [{ inizio: '00:01', fine: '23:58' }], anticipoGiorni: 7, ferieExtra: [] });
  const turno = { insegnanteUid: 'insegnante', insegnanteNome: 'Insegnante Prova', insegnanteEmail: 'insegnante@prova.test', aulaId: 'ipi', aulaNome: 'Aula Studio IPI', fasce: ['00:01-23:58'], stato: 'confermata', creatoTimestamp: 1 };
  await metti('aulaStudioTurni/t0', { ...turno, data: giorno(0) });
  // Prenotazione vecchia, senza la copia anonima: la crea l'app di chi gestisce.
  await metti('aulaStudioPrenotazioni/v0', { aulaId: 'ipi', aulaNome: 'Aula Studio IPI', data: giorno(0), fascia: '00:01-23:58', nome: 'Compagno', cognome: 'Prova', numero: '6', classe: '2A', chiaveStudente: '2A#6', utenteUid: 'studente2', utenteEmail: 'studente2@prova.test', stato: 'Confermata', statoPresenza: 'Non verificato', prenotazioneManuale: false, timestampCreazione: 1 });
  console.log('Dati finti pronti.');
}
main();
