// ============================================================================
// AULA STUDIO — accesso dati Firestore: hook con onSnapshot (tempo reale) e
// funzioni di scrittura (transazionali dove serve evitare race condition).
// ============================================================================
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  Firestore,
  getDoc,
  getDocs,
  onSnapshot,
  query,
  runTransaction,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';

import type { AulaStudioAula, ProfiloAulaStudioStudente, RichiestaTurno } from './aula-studio-types';
import { useEffect, useState } from 'react';

import { inviaAvviso } from '@/utils/invio-avvisi';
import { allineaCopia } from '@/utils/prenotazioni-aule';

import {
  AULA_STUDIO_CONFIG_DEFAULT,
  AULA_STUDIO_PRENOTAZIONI_ATTIVE_DEFAULT,
  AulaStudioConfig,
  AulaStudioPrenotazioniAttive,
  calcolaSemestreCorrente,
  fasciaGiaIniziata,
  parseFasciaStringa,
} from './aula-studio-utils';
import { AULA_STUDIO_CONFIG_GENERALE_ID, AULE_STUDIO_SEED, COLLEZIONI_AULA_STUDIO } from './aula-studio-constants';
import { AulaStudioConfigPerAula, BloccoAulaStudio, PrenotazioneAulaStudio, SanzioneAulaStudio } from './aula-studio-types';

// ---------------------------------------------------------------------------
// AULE — elenco gestibile (aggiunta, riordino, rinomina IT/AR, tipo scuola) delle
// aule del modulo Aula Studio. Seminato una sola volta con le 2 aule iniziali
// (Medie/IPI) se la collection è vuota, poi interamente gestito dal gestore.
// ---------------------------------------------------------------------------

function docToAulaStudioAula(d: any): AulaStudioAula {
  return { id: d.id, ...d.data() } as AulaStudioAula;
}

/** Ascolta in tempo reale l'elenco delle aule Aula Studio, ordinate per "ordine". Semina le 2 aule iniziali (Medie/IPI) alla primissima apertura, se la collection è ancora vuota. */
export function useAulaStudioAule(db: Firestore): { aule: AulaStudioAula[]; caricamento: boolean } {
  const [aule, setAule] = useState<AulaStudioAula[]>([]);
  const [caricamento, setCaricamento] = useState(true);

  useEffect(() => {
    let annullato = false;
    (async () => {
      try {
        const snap = await getDocs(collection(db, COLLEZIONI_AULA_STUDIO.AULE));
        if (snap.empty && !annullato) {
          for (let i = 0; i < AULE_STUDIO_SEED.length; i++) {
            const seed = AULE_STUDIO_SEED[i];
            await setDoc(doc(db, COLLEZIONI_AULA_STUDIO.AULE, seed.id), {
              nome: seed.nome,
              nomeAr: seed.nomeAr,
              tipoScuola: seed.tipoScuola,
              ordine: i,
            });
          }
        }
      } catch {
        // Semina best-effort: se fallisce (permessi, rete), l'onSnapshot sotto mostra comunque quello che c'è.
      }
    })();
    const unsub = onSnapshot(
      collection(db, COLLEZIONI_AULA_STUDIO.AULE),
      (snap) => {
        setAule(snap.docs.map(docToAulaStudioAula).sort((a, b) => (a.ordine ?? 0) - (b.ordine ?? 0)));
        setCaricamento(false);
      },
      () => setCaricamento(false)
    );
    return () => {
      annullato = true;
      unsub();
    };
  }, [db]);

  return { aule, caricamento };
}

export async function aggiungiAulaStudioAula(
  db: Firestore,
  dati: { nome: string; nomeAr: string; tipoScuola: 'medie' | 'ipi'; ordine: number }
): Promise<string> {
  const ref = await addDoc(collection(db, COLLEZIONI_AULA_STUDIO.AULE), dati);
  return ref.id;
}

export async function modificaAulaStudioAula(
  db: Firestore,
  id: string,
  dati: Partial<{ nome: string; nomeAr: string; tipoScuola: 'medie' | 'ipi' }>
): Promise<void> {
  await updateDoc(doc(db, COLLEZIONI_AULA_STUDIO.AULE, id), { ...dati });
}

export async function eliminaAulaStudioAula(db: Firestore, id: string): Promise<void> {
  await deleteDoc(doc(db, COLLEZIONI_AULA_STUDIO.AULE, id));
}

/** Scambia l'ordine tra un'aula e la sua vicina (su/giù), sull'elenco già ordinato passato in ingresso. */
export async function spostaAulaStudioAula(
  db: Firestore,
  auleOrdinate: AulaStudioAula[],
  id: string,
  direzione: 'su' | 'giu'
): Promise<void> {
  const idx = auleOrdinate.findIndex((a) => a.id === id);
  if (idx < 0) return;
  const target = direzione === 'su' ? idx - 1 : idx + 1;
  if (target < 0 || target >= auleOrdinate.length) return;
  const a = auleOrdinate[idx];
  const b = auleOrdinate[target];
  await Promise.all([
    updateDoc(doc(db, COLLEZIONI_AULA_STUDIO.AULE, a.id), { ordine: b.ordine }),
    updateDoc(doc(db, COLLEZIONI_AULA_STUDIO.AULE, b.id), { ordine: a.ordine }),
  ]);
}

// ---------------------------------------------------------------------------
// CONFIGURAZIONE (fasce, posti, anticipo, ferie extra, semestri) — live per aula
// ---------------------------------------------------------------------------

/** Ascolta in tempo reale la configurazione delle due aule Aula Studio. Manca un doc → si usa il default. */
export function useAulaStudioConfig(db: Firestore): {
  configPerAula: AulaStudioConfigPerAula;
  caricamentoConfig: boolean;
} {
  // Ascolto a livello di collection (non più per singolo id fisso): copre automaticamente
  // qualsiasi aula esistente o aggiunta in seguito dal gestore, senza bisogno di conoscerne
  // gli id in anticipo. Un'aula senza documento di configurazione (non ancora salvata)
  // semplicemente non compare qui: i chiamanti usano configPerAula[aulaId] || AULA_STUDIO_CONFIG_DEFAULT.
  const [configPerAula, setConfigPerAula] = useState<AulaStudioConfigPerAula>({});
  const [caricamentoConfig, setCaricamentoConfig] = useState(true);

  useEffect(() => {
    const unsub = onSnapshot(
      collection(db, COLLEZIONI_AULA_STUDIO.CONFIG),
      (snap) => {
        const mappa: AulaStudioConfigPerAula = {};
        snap.docs.forEach((d) => {
          mappa[d.id] = { ...AULA_STUDIO_CONFIG_DEFAULT, ...(d.data() as Partial<AulaStudioConfig>) };
        });
        setConfigPerAula(mappa);
        setCaricamentoConfig(false);
      },
      () => setCaricamentoConfig(false)
    );
    return () => unsub();
  }, [db]);

  return { configPerAula, caricamentoConfig };
}

/** Salva (merge) la configurazione di un'aula. Le prenotazioni già create non vengono toccate. */
export async function salvaAulaStudioConfig(
  db: Firestore,
  aulaId: string,
  config: AulaStudioConfig
): Promise<void> {
  await updateDoc(doc(db, COLLEZIONI_AULA_STUDIO.CONFIG, aulaId), { ...config }).catch(async (err: any) => {
    // Il documento potrebbe non esistere ancora al primo salvataggio: fallback a creazione.
    if (err?.code === 'not-found' || /No document to update/i.test(String(err?.message))) {
      const { setDoc } = await import('firebase/firestore');
      await setDoc(doc(db, COLLEZIONI_AULA_STUDIO.CONFIG, aulaId), { ...config });
      return;
    }
    throw err;
  });
  // Se i posti sono aumentati, chi era in lista d'attesa entra subito (e viene avvisato).
  // Un errore qui non deve far fallire il salvataggio delle impostazioni.
  if (config.posti > 0) {
    try {
      const promossi = await promuoviListaAttesaAula(db, aulaId, config.posti);
      if (promossi.length > 0) await avvisaPromossiAulaStudio(promossi);
    } catch (e) {
      console.warn('Promozione lista d\'attesa dopo modifica posti non riuscita:', e);
    }
  }
}

/**
 * Ascolta in tempo reale lo stato attivo/sospeso delle prenotazioni Aula
 * Studio, separato per tipo scuola (documento "generale" in aulaStudioConfig,
 * distinto dai documenti di config per singola aula). Documento o campo
 * mancante → prenotazioni attive di default (nessuna migrazione richiesta).
 */
/** utenteId: si ricollega dopo il login (prima il database rifiuta la lettura e non riprova da solo). */
export function useAulaStudioPrenotazioniAttive(db: Firestore, utenteId?: string): {
  prenotazioniAttive: AulaStudioPrenotazioniAttive;
  caricamentoPrenotazioniAttive: boolean;
} {
  const [prenotazioniAttive, setPrenotazioniAttive] = useState<AulaStudioPrenotazioniAttive>(
    AULA_STUDIO_PRENOTAZIONI_ATTIVE_DEFAULT
  );
  const [caricamentoPrenotazioniAttive, setCaricamentoPrenotazioniAttive] = useState(true);

  useEffect(() => {
    const unsub = onSnapshot(
      doc(db, COLLEZIONI_AULA_STUDIO.CONFIG, AULA_STUDIO_CONFIG_GENERALE_ID),
      (snap) => {
        const dati = snap.data() as Partial<{ prenotazioniAttiveMedie: boolean; prenotazioniAttiveIpi: boolean }> | undefined;
        setPrenotazioniAttive({
          medie: dati?.prenotazioniAttiveMedie ?? true,
          ipi: dati?.prenotazioniAttiveIpi ?? true,
        });
        setCaricamentoPrenotazioniAttive(false);
      },
      () => setCaricamentoPrenotazioniAttive(false)
    );
    return () => unsub();
  }, [db, utenteId]);

  return { prenotazioniAttive, caricamentoPrenotazioniAttive };
}

/**
 * Attiva o sospende le prenotazioni Aula Studio per un tipo scuola (Medie o
 * IPI). Scrive solo sul documento "generale" di aulaStudioConfig: non tocca
 * la config delle singole aule né alcuna prenotazione/sanzione/blocco già
 * esistente.
 */
export async function salvaAulaStudioPrenotazioniAttive(
  db: Firestore,
  tipoScuola: 'medie' | 'ipi',
  attivo: boolean
): Promise<void> {
  const campo = tipoScuola === 'medie' ? 'prenotazioniAttiveMedie' : 'prenotazioniAttiveIpi';
  await setDoc(doc(db, COLLEZIONI_AULA_STUDIO.CONFIG, AULA_STUDIO_CONFIG_GENERALE_ID), { [campo]: attivo }, { merge: true });
}

// ---------------------------------------------------------------------------
// PRENOTAZIONI — live per (aula, giorno) e per (studente loggato)
// ---------------------------------------------------------------------------

function docToPrenotazione(d: any): PrenotazioneAulaStudio {
  return { id: d.id, ...d.data() } as PrenotazioneAulaStudio;
}

/** Un posto occupato o in lista d'attesa, senza dire di chi è (collection aulaStudioPosti). */
export interface PostoAulaStudio {
  id: string;
  aulaId: string;
  data: string;
  fascia: string;
  stato: 'Confermata' | 'In attesa';
  timestampCreazione: number;
}

/** La parte di una prenotazione che possono leggere tutti: mai nome, classe, numero, email o account. */
const postoDa = (p: any): Omit<PostoAulaStudio, 'id'> => ({
  aulaId: p.aulaId, data: p.data, fascia: p.fascia, stato: p.stato, timestampCreazione: p.timestampCreazione ?? 0,
});
const rifPosto = (db: Firestore, id: string) => doc(db, COLLEZIONI_AULA_STUDIO.POSTI, id);

/** Corregge i posti da oggi in poi se non corrispondono alle prenotazioni. Lo fa l'app di chi gestisce, all'apertura. */
export const allineaPostiAulaStudio = (db: Firestore, dal: string) =>
  allineaCopia(db, COLLEZIONI_AULA_STUDIO.PRENOTAZIONI, COLLEZIONI_AULA_STUDIO.POSTI, dal, postoDa);

/** Posti occupati di un'aula in un giorno, in tempo reale e senza nomi: è quello che vede lo studente. */
export function useAulaStudioPostiGiorno(db: Firestore, aulaId: string | null, dataIso: string | null): PostoAulaStudio[] {
  const [posti, setPosti] = useState<PostoAulaStudio[]>([]);
  useEffect(() => {
    setPosti([]);
    if (!aulaId || !dataIso) return;
    return onSnapshot(
      query(collection(db, COLLEZIONI_AULA_STUDIO.POSTI), where('aulaId', '==', aulaId), where('data', '==', dataIso)),
      (snap) => setPosti(snap.docs.map((x) => ({ id: x.id, ...(x.data() as any) }))),
      (e) => console.warn('Posti Aula Studio non letti:', e)
    );
  }, [db, aulaId, dataIso]);
  return posti;
}

/** Lista d'attesa di una fascia, dal primo all'ultimo. Senza nomi. */
async function listaAttesa(db: Firestore, p: { aulaId: string; data: string; fascia: string }): Promise<string[]> {
  const snap = await getDocs(query(
    collection(db, COLLEZIONI_AULA_STUDIO.POSTI),
    where('aulaId', '==', p.aulaId), where('data', '==', p.data), where('fascia', '==', p.fascia), where('stato', '==', 'In attesa')
  ));
  return snap.docs
    .map((x) => ({ id: x.id, ts: (x.data() as any).timestampCreazione ?? 0 }))
    .sort((a, b) => a.ts - b.ts)
    .map((x) => x.id);
}

/** Tutte le prenotazioni di una data aula in un dato giorno, con i nomi, in tempo reale. Solo per l'appello e l'esportazione. */
export function useAulaStudioPrenotazioniGiorno(
  db: Firestore,
  aulaId: string | null,
  dataIso: string | null
): { prenotazioni: PrenotazioneAulaStudio[]; caricamento: boolean } {
  const [prenotazioni, setPrenotazioni] = useState<PrenotazioneAulaStudio[]>([]);
  const [caricamento, setCaricamento] = useState(true);

  useEffect(() => {
    if (!aulaId || !dataIso) {
      setPrenotazioni([]);
      setCaricamento(false);
      return;
    }
    setCaricamento(true);
    const q = query(
      collection(db, COLLEZIONI_AULA_STUDIO.PRENOTAZIONI),
      where('aulaId', '==', aulaId),
      where('data', '==', dataIso)
    );
    const unsub = onSnapshot(
      q,
      (snap) => {
        setPrenotazioni(snap.docs.map(docToPrenotazione));
        setCaricamento(false);
      },
      () => setCaricamento(false)
    );
    return () => unsub();
  }, [db, aulaId, dataIso]);

  return { prenotazioni, caricamento };
}

/**
 * Tutte le prenotazioni di un'aula fino a oggi (una tantum, non in tempo reale): usato dalla sezione
 * "Storico" del responsabile (giorni passati, ricerca studente, classifica assenze). Caricato solo
 * quando si apre lo Storico, per non leggere tutto il database a ogni apertura della pagina.
 */
export async function caricaStoricoAulaStudio(db: Firestore, aulaId: string): Promise<PrenotazioneAulaStudio[]> {
  // Solo il filtro per aula (come elencaGiorniConAppelloAulaStudio): un secondo filtro sulla data
  // richiederebbe un indice composto su Firestore. Le date future si scartano qui.
  const q = query(collection(db, COLLEZIONI_AULA_STUDIO.PRENOTAZIONI), where('aulaId', '==', aulaId));
  const snap = await getDocs(q);
  const d = new Date();
  const oggi = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  return snap.docs.map(docToPrenotazione).filter((p) => p.data <= oggi);
}

/** Elenco (una tantum, non in tempo reale) delle date che hanno almeno una prenotazione per una data aula — usato dallo "Storico appelli" del responsabile. */
export async function elencaGiorniConAppelloAulaStudio(db: Firestore, aulaId: string): Promise<string[]> {
  const q = query(collection(db, COLLEZIONI_AULA_STUDIO.PRENOTAZIONI), where('aulaId', '==', aulaId));
  const snap = await getDocs(q);
  const date = new Set<string>();
  snap.docs.forEach((d) => {
    const data = (d.data() as any).data;
    if (data) date.add(data);
  });
  return Array.from(date).sort((a, b) => b.localeCompare(a));
}

/** Le prenotazioni Aula Studio dell'utente loggato (usata dalla schermata "Le mie prenotazioni"), in tempo reale. */
export function useAulaStudioMiePrenotazioni(
  db: Firestore,
  uid: string | null
): { miePrenotazioni: PrenotazioneAulaStudio[]; caricamento: boolean } {
  const [miePrenotazioni, setMiePrenotazioni] = useState<PrenotazioneAulaStudio[]>([]);
  const [caricamento, setCaricamento] = useState(true);

  useEffect(() => {
    if (!uid) {
      setMiePrenotazioni([]);
      setCaricamento(false);
      return;
    }
    const q = query(collection(db, COLLEZIONI_AULA_STUDIO.PRENOTAZIONI), where('utenteUid', '==', uid));
    const unsub = onSnapshot(
      q,
      (snap) => {
        const righe = snap.docs.map(docToPrenotazione).sort((a, b) => (a.data + a.fascia).localeCompare(b.data + b.fascia));
        setMiePrenotazioni(righe);
        setCaricamento(false);
      },
      () => setCaricamento(false)
    );
    return () => unsub();
  }, [db, uid]);

  return { miePrenotazioni, caricamento };
}

// ---------------------------------------------------------------------------
// CREAZIONE PRENOTAZIONE (transazionale: conta i posti "Confermata" e decide
// Confermata/In attesa in modo atomico, evitando overbooking da richieste simultanee)
// ---------------------------------------------------------------------------

export interface DatiStudentePrenotazione {
  nome: string;
  cognome: string;
  numero: string;
  classe: string;
  chiaveStudente: string;
  utenteUid: string | null;
  utenteEmail: string | null;
}

/**
 * Chiave del documento "contatore posti" per una data aula/giorno/fascia
 * (collection aulaStudioContatori). Non contiene "/" quindi è sempre un id
 * documento valido; usato per contare i "Confermata" in modo atomico senza
 * dover leggere una query dentro la transazione (il Firestore Web SDK
 * lato client NON supporta transaction.get() su una Query, solo su un
 * singolo DocumentReference — usarlo su una query causava l'errore
 * "Cannot read properties of undefined (reading 'path')" ad ogni tentativo
 * di prenotazione).
 */
function chiaveContatorePosti(aulaId: string, dataIso: string, fasciaStr: string): string {
  return `${aulaId}__${dataIso}__${fasciaStr}`;
}

export async function creaPrenotazioneAulaStudio(
  db: Firestore,
  aulaId: string,
  aulaNome: string,
  dataIso: string,
  fasciaStr: string,
  dati: DatiStudentePrenotazione,
  postiTotali: number
): Promise<{ id: string; stato: 'Confermata' | 'In attesa' }> {
  const prenRef = doc(collection(db, COLLEZIONI_AULA_STUDIO.PRENOTAZIONI));
  const contatoreRef = doc(db, COLLEZIONI_AULA_STUDIO.CONTATORI, chiaveContatorePosti(aulaId, dataIso, fasciaStr));
  const stato = await runTransaction(db, async (transaction) => {
    // Solo get() su DocumentReference dentro la transazione (mai su Query):
    // è l'unica forma supportata dal Firestore Web SDK lato client.
    const contatoreSnap = await transaction.get(contatoreRef);
    const postiOccupati = contatoreSnap.exists() ? (contatoreSnap.data().confermate as number) || 0 : 0;
    const nuovoStato: 'Confermata' | 'In attesa' = postiOccupati < postiTotali ? 'Confermata' : 'In attesa';
    const prenotazione = {
      aulaId,
      aulaNome,
      data: dataIso,
      fascia: fasciaStr,
      ...dati,
      stato: nuovoStato,
      statoPresenza: 'Non verificato',
      prenotazioneManuale: false,
      timestampCreazione: Date.now(),
      createdAt: new Date().toISOString(),
    };
    transaction.set(prenRef, prenotazione);
    transaction.set(rifPosto(db, prenRef.id), postoDa(prenotazione));
    if (nuovoStato === 'Confermata') {
      transaction.set(contatoreRef, { confermate: postiOccupati + 1 }, { merge: true });
    }
    return nuovoStato;
  });
  return { id: prenRef.id, stato };
}

/** Aggiunta manuale di uno studente non prenotato, fatta dal Responsabile durante l'appello. Sempre "Confermata" (non conta contro i posti configurati, riflette chi è fisicamente presente). */
export async function aggiungiManualmenteAulaStudio(
  db: Firestore,
  aulaId: string,
  aulaNome: string,
  dataIso: string,
  fasciaStr: string,
  dati: DatiStudentePrenotazione
): Promise<string> {
  const ref = doc(collection(db, COLLEZIONI_AULA_STUDIO.PRENOTAZIONI));
  const prenotazione = {
    aulaId,
    aulaNome,
    data: dataIso,
    fascia: fasciaStr,
    ...dati,
    stato: 'Confermata',
    statoPresenza: 'Non verificato',
    prenotazioneManuale: true,
    timestampCreazione: Date.now(),
    createdAt: new Date().toISOString(),
  };
  const gruppo = writeBatch(db);
  gruppo.set(ref, prenotazione);
  gruppo.set(rifPosto(db, ref.id), postoDa(prenotazione));
  await gruppo.commit();
  return ref.id;
}

// ---------------------------------------------------------------------------
// CANCELLAZIONE + PROMOZIONE AUTOMATICA DALLA WAITLIST (transazionale)
// ---------------------------------------------------------------------------

export interface PrenotazionePromossa {
  id: string;
  aulaNome: string;
  data: string;
  fascia: string;
}

/**
 * Cancella una prenotazione. Se era "Confermata", promuove atomicamente il primo in lista d'attesa per la
 * stessa aula/data/fascia. Ritorna quale prenotazione è stata promossa (per l'avviso), o null. Non dice di
 * chi è: anche uno studente cancella, e non deve leggere i dati degli altri. L'avviso lo compone il server.
 */
export async function cancellaPrenotazioneAulaStudio(
  db: Firestore,
  prenotazioneId: string
): Promise<PrenotazionePromossa | null> {
  const prenRef = doc(db, COLLEZIONI_AULA_STUDIO.PRENOTAZIONI, prenotazioneId);

  // Lettura FUORI dalla transazione (una Query non è leggibile dentro, lato client). Il candidato viene
  // riletto dentro: se nel frattempo si è ritirato o è già entrato, si passa al successivo.
  const prima = await getDoc(prenRef);
  if (!prima.exists()) return null;
  const cancellata: any = prima.data();
  const contatoreRef = doc(
    db, COLLEZIONI_AULA_STUDIO.CONTATORI, chiaveContatorePosti(cancellata.aulaId, cancellata.data, cancellata.fascia)
  );
  let postiTotali = AULA_STUDIO_CONFIG_DEFAULT.posti;
  let candidati: string[] = [];
  if (cancellata.stato === 'Confermata') {
    const configSnap = await getDoc(doc(db, COLLEZIONI_AULA_STUDIO.CONFIG, cancellata.aulaId));
    postiTotali = (configSnap.data() as any)?.posti ?? postiTotali;
    candidati = (await listaAttesa(db, cancellata)).slice(0, 3);
  }

  return runTransaction(db, async (transaction) => {
    // --- Tutte le letture (get su DocumentReference) prima di ogni scrittura ---
    const prenSnap = await transaction.get(prenRef);
    if (!prenSnap.exists()) return null;
    const dati: any = prenSnap.data();
    const confermata = dati.stato === 'Confermata';
    const contatoreSnap = confermata ? await transaction.get(contatoreRef) : null;
    const confermateAttuali = contatoreSnap?.exists() ? (contatoreSnap.data().confermate as number) || 0 : 0;
    // Se i posti sono stati ridotti e i confermati sono ancora troppi, il posto liberato non si riassegna.
    let promossa: { id: string; posto: any } | null = null;
    if (confermata && confermateAttuali > 0 && confermateAttuali <= postiTotali) {
      for (const id of candidati) {
        const posto = await transaction.get(rifPosto(db, id));
        if (posto.exists() && (posto.data() as any).stato === 'In attesa') {
          promossa = { id, posto: posto.data() };
          break;
        }
      }
    }

    // --- Scritture ---
    transaction.delete(prenRef);
    transaction.delete(rifPosto(db, prenotazioneId));
    if (promossa) {
      // Conteggio "Confermata" invariato: una prenotazione esce, una entra.
      transaction.update(doc(db, COLLEZIONI_AULA_STUDIO.PRENOTAZIONI, promossa.id), { stato: 'Confermata' });
      transaction.update(rifPosto(db, promossa.id), { stato: 'Confermata' });
      return { id: promossa.id, aulaNome: dati.aulaNome, data: dati.data, fascia: dati.fascia };
    }
    if (confermata) transaction.set(contatoreRef, { confermate: Math.max(0, confermateAttuali - 1) }, { merge: true });
    return null;
  });
}

/**
 * Promuove dalla lista d'attesa quanti studenti ci stanno nei posti liberi, per
 * tutte le fasce non ancora iniziate di un'aula (es. dopo che il responsabile ha
 * AUMENTATO i posti). Ogni promozione è una transazione: rilegge contatore e
 * candidato, quindi resta corretta anche con prenotazioni/cancellazioni in corso.
 */
export async function promuoviListaAttesaAula(
  db: Firestore,
  aulaId: string,
  postiTotali: number
): Promise<PrenotazionePromossa[]> {
  const snap = await getDocs(
    query(
      collection(db, COLLEZIONI_AULA_STUDIO.PRENOTAZIONI),
      where('aulaId', '==', aulaId),
      where('stato', '==', 'In attesa')
    )
  );
  const gruppi: Record<string, any[]> = {};
  snap.docs.forEach((d) => {
    const p: any = { id: d.id, ref: d.ref, ...d.data() };
    const f = parseFasciaStringa(p.fascia);
    if (!f || fasciaGiaIniziata(p.data, f)) return;
    const k = `${p.data}__${p.fascia}`;
    (gruppi[k] = gruppi[k] || []).push(p);
  });

  const promossi: PrenotazionePromossa[] = [];
  for (const lista of Object.values(gruppi)) {
    lista.sort((a, b) => (a.timestampCreazione ?? 0) - (b.timestampCreazione ?? 0));
    for (const cand of lista) {
      const contatoreRef = doc(db, COLLEZIONI_AULA_STUDIO.CONTATORI, chiaveContatorePosti(aulaId, cand.data, cand.fascia));
      const esito = await runTransaction(db, async (tx) => {
        const contSnap = await tx.get(contatoreRef);
        const candSnap = await tx.get(cand.ref);
        const confermate = contSnap.exists() ? (contSnap.data().confermate as number) || 0 : 0;
        if (confermate >= postiTotali) return 'pieno';
        if (!candSnap.exists() || (candSnap.data() as any).stato !== 'In attesa') return 'saltato';
        tx.update(cand.ref, { stato: 'Confermata' });
        tx.set(rifPosto(db, cand.id), postoDa({ ...(candSnap.data() as any), stato: 'Confermata' }));
        tx.set(contatoreRef, { confermate: confermate + 1 }, { merge: true });
        return 'promosso';
      });
      if (esito === 'pieno') break;
      if (esito === 'promosso') {
        promossi.push({
          id: cand.id,
          aulaNome: cand.aulaNome,
          data: cand.data,
          fascia: cand.fascia,
        });
      }
    }
  }
  return promossi;
}

/**
 * Avvisa (notifica nell'app + notifica push) gli studenti appena passati dalla
 * lista d'attesa a "Confermata". Messaggio semplice, in italiano e in arabo,
 * indipendente dalla lingua di chi ha causato la promozione.
 */
export async function avvisaPromossiAulaStudio(promossi: PrenotazionePromossa[]): Promise<void> {
  await Promise.all(promossi.map((p) => inviaAvviso('promozione_aula_studio', p.id)));
}

/** Posizione (1 = il primo) di una prenotazione "In attesa" nella lista d'attesa della sua aula/giorno/fascia. */
export async function posizioneListaAttesa(
  db: Firestore,
  p: { id: string; aulaId: string; data: string; fascia: string }
): Promise<number | null> {
  const indice = (await listaAttesa(db, p)).indexOf(p.id);
  return indice >= 0 ? indice + 1 : null;
}

/** Aggiorna lo stato di presenza (appello) di una prenotazione. */
export async function aggiornaStatoPresenza(
  db: Firestore,
  prenotazioneId: string,
  statoPresenza: string
): Promise<void> {
  await updateDoc(doc(db, COLLEZIONI_AULA_STUDIO.PRENOTAZIONI, prenotazioneId), { statoPresenza });
}

// ---------------------------------------------------------------------------
// SANZIONI (pallini rossi) e BLOCCHI
// ---------------------------------------------------------------------------

export async function aggiungiPallinoRosso(
  db: Firestore,
  sanzione: Omit<SanzioneAulaStudio, 'id'>
): Promise<void> {
  await addDoc(collection(db, COLLEZIONI_AULA_STUDIO.SANZIONI), { ...sanzione });
}

/** Rimuove un pallino (sanzione) già assegnato — riservato a Preside/Vice Preside IPI. */
export async function rimuoviPallino(db: Firestore, sanzioneId: string): Promise<void> {
  await deleteDoc(doc(db, COLLEZIONI_AULA_STUDIO.SANZIONI, sanzioneId));
}

/** Numero di pallini rossi dello studente nel semestre corrente. */
export async function contaPalliniSemestre(db: Firestore, chiaveStudente: string, semestre: string): Promise<number> {
  const q = query(
    collection(db, COLLEZIONI_AULA_STUDIO.SANZIONI),
    where('chiaveStudente', '==', chiaveStudente),
    where('semestre', '==', semestre)
  );
  const snap = await getDocs(q);
  return snap.size;
}

/** Ascolta in tempo reale tutte le sanzioni Aula Studio (usato dal Responsabile per calcolare i pallini per fascia durante l'appello). */
export function useAulaStudioSanzioni(db: Firestore): { sanzioni: SanzioneAulaStudio[]; caricamento: boolean } {
  const [sanzioni, setSanzioni] = useState<SanzioneAulaStudio[]>([]);
  const [caricamento, setCaricamento] = useState(true);
  useEffect(() => {
    const unsub = onSnapshot(
      collection(db, COLLEZIONI_AULA_STUDIO.SANZIONI),
      (snap) => {
        setSanzioni(snap.docs.map((d) => ({ id: d.id, ...(d.data() as any) })));
        setCaricamento(false);
      },
      () => setCaricamento(false)
    );
    return () => unsub();
  }, [db]);
  return { sanzioni, caricamento };
}

export async function creaBloccoAulaStudio(db: Firestore, blocco: Omit<BloccoAulaStudio, 'id'>): Promise<void> {
  await addDoc(collection(db, COLLEZIONI_AULA_STUDIO.BLOCCHI), { ...blocco });
}

/** Elimina un singolo documento di blocco (usato per "sblocca" / cambio provvedimento). */
export async function eliminaBloccoAulaStudio(db: Firestore, id: string): Promise<void> {
  await deleteDoc(doc(db, COLLEZIONI_AULA_STUDIO.BLOCCHI, id));
}

/** Il blocco attivo più recente per uno studente (bloccatoFino >= oggi), o null se non bloccato. */
export async function ottieniBloccoAttivo(
  db: Firestore,
  chiaveStudente: string,
  oggiIsoStr: string
): Promise<BloccoAulaStudio | null> {
  const q = query(collection(db, COLLEZIONI_AULA_STUDIO.BLOCCHI), where('chiaveStudente', '==', chiaveStudente));
  const snap = await getDocs(q);
  const blocchi = snap.docs
    .map((d) => ({ id: d.id, ...(d.data() as any) }) as BloccoAulaStudio)
    .filter((b) => b.bloccatoFino >= oggiIsoStr)
    .sort((a, b) => (a.bloccatoFino < b.bloccatoFino ? 1 : -1));
  return blocchi[0] || null;
}

/** Ascolta in tempo reale tutti i blocchi Aula Studio (usato dal Responsabile/Studente per mostrare subito lo stato). */
export function useAulaStudioBlocchi(db: Firestore): { blocchi: BloccoAulaStudio[]; caricamento: boolean } {
  const [blocchi, setBlocchi] = useState<BloccoAulaStudio[]>([]);
  const [caricamento, setCaricamento] = useState(true);
  useEffect(() => {
    const unsub = onSnapshot(
      collection(db, COLLEZIONI_AULA_STUDIO.BLOCCHI),
      (snap) => {
        setBlocchi(snap.docs.map((d) => ({ id: d.id, ...(d.data() as any) })));
        setCaricamento(false);
      },
      () => setCaricamento(false)
    );
    return () => unsub();
  }, [db]);
  return { blocchi, caricamento };
}

/** Controlla se l'utente ha già una prenotazione Aula Studio in una delle fasce richieste di quel giorno, in un'aula qualsiasi. Evita la doppia prenotazione stessa fascia tra Medie e IPI. */
export async function trovaConflittoStessaFascia(
  db: Firestore,
  uid: string,
  dataIso: string,
  fasceRichieste: string[]
): Promise<string | null> {
  const q = query(
    collection(db, COLLEZIONI_AULA_STUDIO.PRENOTAZIONI),
    where('utenteUid', '==', uid),
    where('data', '==', dataIso)
  );
  const snap = await getDocs(q);
  const esistente = snap.docs.map((d) => d.data() as any).find((p) => fasceRichieste.includes(p.fascia));
  return esistente ? esistente.fascia : null;
}

// ---------------------------------------------------------------------------
// PROFILO STUDENTE AULA STUDIO — wizard di primo accesso (tipo scuola, classe,
// numero di registro, nome/cognome), salvato una sola volta sul profilo utente
// (users/{uid}) e riusato per tutte le prenotazioni future senza richiederlo più.
// ---------------------------------------------------------------------------

/** Salva sul profilo utente i dati raccolti dal wizard di registrazione Aula Studio. */
export async function salvaProfiloAulaStudio(
  db: Firestore,
  uid: string,
  dati: ProfiloAulaStudioStudente
): Promise<void> {
  await updateDoc(doc(db, 'users', uid), {
    aulaStudioTipoScuola: dati.tipoScuola,
    aulaStudioClasse: dati.classe,
    aulaStudioNumeroRegistro: dati.numeroRegistro,
    aulaStudioNomeStudente: dati.nomeStudente,
    aulaStudioCognomeStudente: dati.cognomeStudente,
    aulaStudioProfiloCompletato: true,
  });
}

// ---------------------------------------------------------------------------
// RICHIESTE TURNO INSEGNANTI — un insegnante richiede di fare assistenza
// volontaria in Aula Studio (aula/giorno/una o più fasce); un gestore Aula
// Studio conferma o rifiuta; se nessuno decide entro la fine dell'ultima
// fascia richiesta, la richiesta scade automaticamente (vedi scaduraTurno,
// chiamata lato client dai componenti che ascoltano useAulaStudioTurni).
// ---------------------------------------------------------------------------

/** Ascolta in tempo reale tutte le richieste di turno (usato sia dall'insegnante per "le mie richieste" sia dai gestori per la coda di approvazione). */
export function useAulaStudioTurni(db: Firestore): { turni: RichiestaTurno[]; caricamento: boolean } {
  const [turni, setTurni] = useState<RichiestaTurno[]>([]);
  const [caricamento, setCaricamento] = useState(true);
  useEffect(() => {
    const unsub = onSnapshot(
      collection(db, COLLEZIONI_AULA_STUDIO.TURNI),
      (snap) => {
        setTurni(snap.docs.map((d) => ({ id: d.id, ...(d.data() as any) }) as RichiestaTurno));
        setCaricamento(false);
      },
      () => setCaricamento(false)
    );
    return () => unsub();
  }, [db]);
  return { turni, caricamento };
}

export async function richiediTurno(
  db: Firestore,
  dati: Omit<RichiestaTurno, 'id' | 'stato' | 'creatoTimestamp'>
): Promise<string> {
  const ref = await addDoc(collection(db, COLLEZIONI_AULA_STUDIO.TURNI), {
    ...dati,
    stato: 'in attesa',
    creatoTimestamp: Date.now(),
  });
  return ref.id;
}

/** Il responsabile assegna direttamente un turno a un insegnante (senza passare da una sua richiesta): il documento viene creato già "confermata". */
export async function assegnaTurno(
  db: Firestore,
  dati: Omit<RichiestaTurno, 'id' | 'stato' | 'creatoTimestamp' | 'decisoDaUid' | 'decisoDaNome' | 'decisoTimestamp'>,
  decisoDaUid: string,
  decisoDaNome: string
): Promise<string> {
  const adesso = Date.now(); // creato e deciso insieme: così l'avviso dice "assegnato", non "confermato"
  const ref = await addDoc(collection(db, COLLEZIONI_AULA_STUDIO.TURNI), {
    ...dati,
    stato: 'confermata',
    creatoTimestamp: adesso,
    decisoDaUid,
    decisoDaNome,
    decisoTimestamp: adesso,
  });
  return ref.id;
}

export async function confermaTurno(db: Firestore, id: string, decisoDaUid: string, decisoDaNome: string): Promise<void> {
  await updateDoc(doc(db, COLLEZIONI_AULA_STUDIO.TURNI, id), {
    stato: 'confermata',
    decisoDaUid,
    decisoDaNome,
    decisoTimestamp: Date.now(),
  });
}

export async function rifiutaTurno(db: Firestore, id: string, decisoDaUid: string, decisoDaNome: string): Promise<void> {
  await updateDoc(doc(db, COLLEZIONI_AULA_STUDIO.TURNI, id), {
    stato: 'rifiutata',
    decisoDaUid,
    decisoDaNome,
    decisoTimestamp: Date.now(),
  });
}

/** Marca una richiesta come scaduta (nessuna decisione presa entro la fine della fascia). */
export async function scaduraTurno(db: Firestore, id: string): Promise<void> {
  await updateDoc(doc(db, COLLEZIONI_AULA_STUDIO.TURNI, id), { stato: 'scaduta' });
}

export { calcolaSemestreCorrente };
