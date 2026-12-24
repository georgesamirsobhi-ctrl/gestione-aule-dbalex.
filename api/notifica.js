// Funzione serverless (Vercel) che invia gli avvisi dell'app (campanella + notifica sul telefono).
//
// Perché sul server: per avvisare qualcuno bisogna conoscere ruolo, preferenze e telefono degli altri.
// Prima ogni app scaricava l'elenco di tutti gli utenti; ora quei dati li legge solo il server.
//
//   POST /api/notifica
//   Header:  Authorization: Bearer <idToken di chi ha compiuto l'azione>
//   Body:    { "evento": "nuova_prenotazione", "id": "<id del documento>" }
//
// L'app dice solo COSA è successo: il server controlla che sia vero e che chi chiama ne abbia
// diritto, poi sceglie destinatari e testo. Ogni avviso ha un id fisso: ripetere la chiamata non lo duplica.
const { initializeApp, getApps, cert } = require('firebase-admin/app');
const { getAuth } = require('firebase-admin/auth');
const { getFirestore } = require('firebase-admin/firestore');
const R = require('./_condiviso/regole.js');

if (!getApps().length) {
  const projectId = process.env.FIREBASE_PROJECT_ID;
  initializeApp(process.env.FIRESTORE_EMULATOR_HOST ? { projectId } : {
    credential: cert({
      projectId,
      clientEmail: process.env.FIREBASE_CLIENT_EMAIL,
      privateKey: (process.env.FIREBASE_PRIVATE_KEY || '').replace(/\\n/g, '\n'),
    }),
  });
}

// L'app Android non usa il CORS.
const ORIGINI_AMMESSE = [
  'https://gestione-aule-dbalex.vercel.app',
  'https://gestione-aule-f9286.web.app',
  'https://gestione-aule-f9286.firebaseapp.com',
];
const EXPO_PUSH_URL = process.env.EXPO_PUSH_URL || 'https://exp.host/--/api/v2/push/send';

class Rifiuto extends Error {
  constructor(stato, messaggio) { super(messaggio); this.stato = stato; }
}
const esigi = (condizione, stato, messaggio) => { if (!condizione) throw new Rifiuto(stato, messaggio); };

const bilingue = (chiave, ...arg) => `${R.t(chiave, 'it', ...arg)} / ${R.t(chiave, 'ar', ...arg)}`;
const bilingueCorpo = (chiave, ...arg) => `${R.t(chiave, 'it', ...arg)}\n${R.t(chiave, 'ar', ...arg)}`;

async function leggi(db, collezione, id) {
  esigi(typeof id === 'string' && id && !id.includes('/'), 400, 'id mancante');
  const s = await db.collection(collezione).doc(id).get();
  esigi(s.exists, 404, 'Documento non trovato');
  return { ...s.data(), id: s.id };
}
const elenco = async (richiesta) => (await richiesta.get()).docs.map((d) => ({ ...d.data(), id: d.id }));
const CAMPI_UTENTE = ['email', 'role', 'permessiSovrascritti', 'notifichePrefs', 'pushToken', 'bloccato'];
const tuttiGliUtenti = (db) => elenco(db.collection('users').select(...CAMPI_UTENTE));
const unUtente = async (db, uid) => (uid ? elenco(db.collection('users').where('__name__', '==', uid).select(...CAMPI_UTENTE)) : []);

/** Aula o classe prenotata, con reparto e anno come li vede l'app. */
async function aulaPrenotata(db, aulaId, sezioni) {
  const id = String(aulaId || '');
  if (id.startsWith('classe_')) {
    const s = await db.collection('classi').doc(id.slice(7)).get();
    if (!s.exists) return null;
    const c = s.data();
    const chiave = c.tipo === 'ipi' ? 'professionale' : 'base';
    const sez = sezioni.find((x) => R.chiaveSezione(x) === chiave);
    return { nome: c.nome, sezione: sez ? sez.nome : undefined, anno: c.tipo === 'ipi' ? R.annoClasse(c) : null };
  }
  if (!id || id.includes('/')) return null;
  const s = await db.collection('aule').doc(id).get();
  return s.exists ? s.data() : null;
}

const riceveManutenzione = (u) => R.puoGestireManutenzione(u.role) || R.RUOLI_TIPO_SEGRETERIA.includes(u.role);

/** Ogni evento restituisce: { idAvviso, categoria, titolo, corpo, extra, destinatari }. */
const EVENTI = {
  async nuova_prenotazione(db, io, id) {
    const p = await leggi(db, 'prenotazioni', id);
    esigi(p.utenteEmail === io.email, 403, 'Prenotazione di un altro utente');
    if (p.stato !== 'In attesa') return null; // Direttore/Economo: già approvata, nessun avviso
    const sezioni = await elenco(db.collection('sezioni'));
    const contesto = R.contestoPrenotazione(await aulaPrenotata(db, p.aulaId, sezioni), p.sezione, p.fasce, sezioni);
    return {
      idAvviso: `nuova_prenotazione_${id}`, categoria: 'nuova_prenotazione',
      titolo: bilingue('notificaNuovaRichiestaTitolo', p.aulaNome),
      corpo: bilingueCorpo('notificaNuovaRichiestaCorpo', p.utenteNome, p.aulaNome, p.data),
      extra: { tipo: 'nuova_richiesta', aulaNome: p.aulaNome || '', data: p.data || '' },
      destinatari: (await tuttiGliUtenti(db)).filter((u) => u.id !== io.uid && R.puoApprovare(u, contesto)),
    };
  },

  async esito_prenotazione(db, io, id) {
    esigi(R.haPermesso(io, 'puoApprovarePrenotazioni', R.puoApprovarePrenotazioni), 403, 'Non puoi decidere le prenotazioni');
    const p = await leggi(db, 'prenotazioni', id);
    esigi(p.stato === 'Approvata' || p.stato === 'Rifiutata', 409, 'Prenotazione non ancora decisa');
    const nome = p.stato === 'Approvata' ? 'notificaApprovata' : 'notificaRifiutata';
    const fasce = Array.isArray(p.fasce) ? p.fasce : [];
    return {
      idAvviso: `esito_${id}_${p.stato}`, categoria: 'esito_prenotazione',
      titolo: bilingue(`${nome}Titolo`, p.aulaNome),
      corpo: bilingueCorpo(`${nome}Corpo`, p.aulaNome, p.data, fasce.join(', ')),
      extra: { tipo: p.stato === 'Approvata' ? 'approvazione' : 'rifiuto', prenotazioneId: id, aulaNome: p.aulaNome || '', data: p.data || '', fasce },
      destinatari: p.utenteEmail ? await elenco(db.collection('users').where('email', '==', p.utenteEmail).select(...CAMPI_UTENTE)) : [],
    };
  },

  async nuova_segnalazione(db, io, id) {
    const s = await leggi(db, 'manutenzione', id);
    esigi(s.utenteEmail === io.email, 403, 'Segnalazione di un altro utente');
    return {
      idAvviso: `segnalazione_${id}`, categoria: 'nuova_segnalazione',
      titolo: bilingue('notificaNuovaSegnalazioneTitolo', s.aulaNome),
      corpo: bilingueCorpo('notificaNuovaSegnalazioneCorpo', s.utenteNome, s.aulaNome, s.tipoGuasto),
      extra: { tipo: 'nuova_segnalazione', aulaNome: s.aulaNome || '' },
      destinatari: (await tuttiGliUtenti(db)).filter((u) => u.id !== io.uid && riceveManutenzione(u)),
    };
  },

  async stato_segnalazione(db, io, id) {
    esigi(R.haPermesso(io, 'puoGestireManutenzione', R.puoGestireManutenzione), 403, 'Non gestisci la manutenzione');
    const s = await leggi(db, 'manutenzione', id);
    if (s.stato !== 'In lavorazione' && s.stato !== 'Risolto') return null;
    const inLavorazione = s.stato === 'In lavorazione';
    const nome = inLavorazione ? 'notificaSegnalazioneInLavorazione' : 'notificaSegnalazioneRisolta';
    const quando = String((inLavorazione ? s.tsPresaInCarico : s.tsRisoluzione) || '').replace(/\W/g, '');
    return {
      idAvviso: `segnalazione_${id}_${inLavorazione ? 'inizio' : 'fine'}_${quando}`,
      categoria: inLavorazione ? 'inizio_lavoro' : 'fine_lavoro',
      titolo: bilingue(`${nome}Titolo`, s.aulaNome),
      corpo: bilingueCorpo(`${nome}Corpo`, s.aulaNome),
      extra: { tipo: inLavorazione ? 'segnalazione_in_lavorazione' : 'segnalazione_risolta', segnalazioneId: id, aulaNome: s.aulaNome || '' },
      destinatari: (await tuttiGliUtenti(db)).filter((u) => u.id !== io.uid && u.email !== s.utenteEmail && riceveManutenzione(u)),
    };
  },

  async richiesta_insegnante(db, io) {
    esigi(io.richiestaInsegnante === 'in attesa', 409, 'Nessuna richiesta in attesa');
    return {
      idAvviso: `insegnante_${io.uid}_${String(io.richiestaInsegnanteIl || '').replace(/\W/g, '')}`, categoria: 'richiesta_insegnante',
      titolo: 'Nuova richiesta insegnante / طلب معلم جديد',
      corpo: `${io.nome || io.email} (${io.email}) chiede di essere confermato come insegnante. Impostazioni → Richieste insegnanti.`,
      extra: { richiestaInsegnanteUid: io.uid },
      destinatari: (await tuttiGliUtenti(db)).filter((u) => u.id !== io.uid && R.haPermesso(u, 'puoConfermareInsegnanti', R.puoConfermareInsegnanti)),
    };
  },

  async esito_insegnante(db, io, id) {
    esigi(R.haPermesso(io, 'puoConfermareInsegnanti', R.puoConfermareInsegnanti), 403, 'Non puoi confermare gli insegnanti');
    const u = await leggi(db, 'users', id);
    esigi(u.richiestaInsegnante === 'confermata' || u.richiestaInsegnante === 'rifiutata', 409, 'Richiesta non ancora decisa');
    const conferma = u.richiestaInsegnante === 'confermata';
    return {
      idAvviso: `esito_insegnante_${id}_${String(u.richiestaInsegnanteDecisaIl || '').replace(/\W/g, '')}`, categoria: null,
      titolo: conferma ? 'Sei stato confermato come insegnante / تم تأكيدك كمعلم' : 'Richiesta insegnante rifiutata / تم رفض طلب المعلم',
      corpo: conferma
        ? 'Ora vedi le funzioni degli insegnanti (es. turni in Aula Studio). / يمكنك الآن استخدام وظائف المعلمين.'
        : 'Al prossimo accesso completa di nuovo il profilo. / عند الدخول القادم أكمل ملفك الشخصي من جديد.',
      extra: {}, destinatari: await unUtente(db, id),
    };
  },

  async richiesta_turno(db, io, id) {
    const r = await leggi(db, 'aulaStudioTurni', id);
    esigi(r.insegnanteUid === io.uid, 403, 'Turno di un altro insegnante');
    const aula = await leggi(db, 'aulaStudioAule', r.aulaId);
    return {
      idAvviso: `turno_${id}`, categoria: 'richiesta_turno_aula_studio',
      titolo: 'Nuova richiesta di turno / طلب مناوبة جديد',
      corpo: `${r.insegnanteNome} — ${r.aulaNome} — ${r.data} — ${(r.fasce || []).join(', ')}`,
      extra: { richiestaTurnoId: id },
      destinatari: (await tuttiGliUtenti(db)).filter((u) => {
        if (u.id === io.uid || !R.haPermesso(u, 'puoGestireAulaStudio', R.puoGestireAulaStudio)) return false;
        const tipo = R.aulaStudioTipoScuolaConsentito(u.role || '');
        return !tipo || tipo === aula.tipoScuola;
      }),
    };
  },

  async esito_turno(db, io, id) {
    esigi(R.haPermesso(io, 'puoGestireAulaStudio', R.puoGestireAulaStudio), 403, 'Non gestisci Aula Studio');
    const r = await leggi(db, 'aulaStudioTurni', id);
    const titoli = {
      confermata: r.creatoTimestamp && r.creatoTimestamp === r.decisoTimestamp
        ? 'Ti è stato assegnato un turno / تم تعيين مناوبة لك' : 'Richiesta turno confermata / تم تأكيد طلب الدور',
      rifiutata: 'Richiesta turno rifiutata / تم رفض طلب الدور',
      scaduta: 'Richiesta turno scaduta / انتهت صلاحية طلب الدور',
    };
    esigi(titoli[r.stato], 409, 'Turno non ancora deciso');
    return {
      idAvviso: `esito_turno_${id}_${r.stato}`, categoria: 'esito_turno_aula_studio', titolo: titoli[r.stato],
      corpo: `${r.aulaNome} — ${r.data} — ${(r.fasce || []).join(', ')}`,
      extra: { richiestaTurnoId: id }, destinatari: await unUtente(db, r.insegnanteUid),
    };
  },

  // Chi cancella un posto (anche uno studente) fa entrare il primo in lista d'attesa.
  async promozione_aula_studio(db, io, id) {
    const p = await leggi(db, 'aulaStudioPrenotazioni', id);
    esigi(p.stato === 'Confermata', 409, 'Posto non confermato');
    esigi(p.utenteUid !== io.uid, 409, 'Nessuno da avvisare');
    const [aa, mm, gg] = String(p.data).split('-');
    const giorno = gg && mm && aa ? `${gg}/${mm}/${aa}` : p.data;
    return {
      idAvviso: `promozione_${id}`, categoria: 'esito_prenotazione',
      titolo: '✅ Hai il posto in Aula Studio! / ✅ لديك مقعد في قاعة الدراسة!',
      corpo: `Si è liberato un posto e ora è tuo: ${p.aulaNome}, ${giorno}, ore ${p.fascia}. Ti aspettiamo!` +
        `\nتوفّر مقعد وأصبح لك: ${p.aulaNome}، ${giorno}، الساعة ${p.fascia}. ننتظرك!`,
      extra: { tipo: 'aula_studio_promozione' }, destinatari: await unUtente(db, p.utenteUid),
    };
  },
};

async function consegna(db, avviso) {
  const createdAt = new Date().toISOString();
  const push = [];
  let inviati = 0;
  await Promise.all(avviso.destinatari.map(async (u) => {
    if (u.bloccato === true || (avviso.categoria && (u.notifichePrefs || {})[avviso.categoria] === false)) return;
    try {
      await db.collection('notifiche').doc(`${avviso.idAvviso}_${u.id}`).create({
        ...avviso.extra, utenteId: u.id, titolo: avviso.titolo, corpo: avviso.corpo, letta: false, createdAt,
      });
    } catch (e) {
      if (e && e.code === 6) return; // già avvisato
      throw e;
    }
    inviati++;
    if (u.pushToken) push.push({ to: u.pushToken, title: avviso.titolo, body: avviso.corpo, sound: 'default', data: avviso.extra });
  }));
  // La campanella è già salvata: se il servizio delle notifiche non risponde, non è un errore.
  for (let i = 0; i < push.length; i += 100) {
    await fetch(EXPO_PUSH_URL, {
      method: 'POST', headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
      body: JSON.stringify(push.slice(i, i + 100)), signal: AbortSignal.timeout(6000),
    }).catch((e) => console.warn('Notifica sul telefono non inviata:', e.message));
  }
  return inviati;
}

let collegamentoProvato = false;

module.exports = async (req, res) => {
  const origine = req.headers.origin;
  if (ORIGINI_AMMESSE.includes(origine) || (process.env.FIRESTORE_EMULATOR_HOST && origine)) res.setHeader('Access-Control-Allow-Origin', origine);
  res.setHeader('Vary', 'Origin');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  if (req.method === 'OPTIONS') { res.status(204).end(); return; }

  try {
    const db = getFirestore();
    if (req.method === 'GET') {
      // Controllo dopo ogni pubblicazione: il server riesce a leggere il database? Non restituisce dati.
      if (!collegamentoProvato) { await db.collection('configurazione').doc('dominiConsentiti').get(); collegamentoProvato = true; }
      res.status(200).json({ ok: true });
      return;
    }
    esigi(req.method === 'POST', 405, 'Metodo non consentito');
    const intestazione = req.headers.authorization || '';
    esigi(intestazione.startsWith('Bearer '), 401, 'Token mancante');
    const token = await getAuth().verifyIdToken(intestazione.slice(7), true)
      .catch((e) => { throw String(e && e.code).startsWith('auth/') ? new Rifiuto(401, 'Sessione scaduta') : e; });

    let corpo = {};
    try { corpo = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {}); } catch { throw new Rifiuto(400, 'Richiesta non valida'); }
    const evento = Object.hasOwn(EVENTI, corpo.evento) ? EVENTI[corpo.evento] : null;
    esigi(evento, 400, 'Evento sconosciuto');

    const mio = await db.collection('users').doc(token.uid).get();
    const io = { ...(mio.data() || {}), uid: token.uid, email: token.email };
    esigi(mio.exists && io.bloccato !== true && (token.email_verified === true || io.creatoDaGestore === true), 403, 'Utente non autorizzato');

    const avviso = await evento(db, io, corpo.id);
    res.status(200).json({ ok: true, inviati: avviso ? await consegna(db, avviso) : 0 });
  } catch (e) {
    if (e instanceof Rifiuto) { res.status(e.stato).json({ error: e.message }); return; }
    console.error('notifica error:', e);
    res.status(500).json({ error: 'Avviso non inviato.' });
  }
};
