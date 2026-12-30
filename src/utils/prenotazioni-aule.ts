// ============================================================================
// PRENOTAZIONI DELLE AULE — scrittura sicura, senza doppie prenotazioni.
//
// Due difese, perché una sola non basta:
//  1. si rileggono dal server le prenotazioni di quell'aula in quel giorno
//     (non ci si fida dell'elenco già sullo schermo, che può essere vecchio);
//  2. ogni fascia ha un documento-segnaposto in "prenotazioniSlot", scritto in
//     transazione: se due persone premono "Prenota" nello stesso istante, solo
//     la prima passa.
// Il segnaposto contiene solo l'id della prenotazione: se quella è stata
// eliminata o rifiutata, la fascia torna libera da sola.
// ============================================================================
import {
  collection,
  doc,
  type Firestore,
  getDocsFromServer,
  query,
  runTransaction,
  where,
  writeBatch,
} from 'firebase/firestore';

export const COLLEZIONE_SLOT = 'prenotazioniSlot';

/**
 * Orari occupati, leggibili da tutti: stesso id della prenotazione ma senza nomi, email né motivo.
 * I dati completi (collezione "prenotazioni") li legge solo chi gestisce e chi ha prenotato.
 */
export const COLLEZIONE_OCCUPAZIONE = 'occupazione';
const occupazioneDa = (p: any) => ({
  aulaId: p.aulaId ?? null, aulaNome: p.aulaNome ?? null, sezione: p.sezione ?? null, data: p.data, fasce: p.fasce ?? [], stato: p.stato,
});

/** Da 'HH:MM-HH:MM' ai minuti [inizio, fine]. null se il formato è diverso. */
function minutiFascia(fascia: string): [number, number] | null {
  const m = /^(\d{1,2}):(\d{2})\s*-\s*(\d{1,2}):(\d{2})$/.exec((fascia || '').trim());
  if (!m) return null;
  return [Number(m[1]) * 60 + Number(m[2]), Number(m[3]) * 60 + Number(m[4])];
}

/** true se almeno una fascia del primo elenco si sovrappone a una del secondo (anche solo in parte). */
export function fasceSovrapposte(a: string[] | undefined, b: string[] | undefined): boolean {
  return (a || []).some((x) =>
    (b || []).some((y) => {
      if (x === y) return true;
      const p = minutiFascia(x);
      const q = minutiFascia(y);
      return !!p && !!q && p[0] < q[1] && q[0] < p[1];
    })
  );
}

/** Id del segnaposto di una fascia. */
export const idSlot = (aulaId: string, data: string, fascia: string) =>
  `${aulaId}__${data}__${fascia}`.replace(/\//g, '_');

async function prenotazioniDelGiorno(db: Firestore, collezione: string, aulaId: string, data: string) {
  const snap = await getDocsFromServer(
    query(collection(db, collezione), where('aulaId', '==', aulaId), where('data', '==', data))
  );
  return snap.docs.map((d) => ({ id: d.id, ...(d.data() as any) }));
}

/** Crea la prenotazione se l'aula è libera. Restituisce l'id, o null se nel frattempo è stata occupata. */
export async function creaPrenotazioneAula(
  db: Firestore,
  dati: { aulaId: string; data: string; fasce: string[]; [campo: string]: any }
): Promise<string | null> {
  const esistenti = await prenotazioniDelGiorno(db, COLLEZIONE_OCCUPAZIONE, dati.aulaId, dati.data);
  if (esistenti.some((p) => p.stato !== 'Rifiutata' && fasceSovrapposte(p.fasce, dati.fasce))) return null;

  const nuovaRef = doc(collection(db, 'prenotazioni'));
  const slotRefs = dati.fasce.map((f) => doc(db, COLLEZIONE_SLOT, idSlot(dati.aulaId, dati.data, f)));
  return runTransaction(db, async (tx) => {
    // Prima tutte le letture, poi le scritture (richiesto da Firestore).
    const slot = await Promise.all(slotRefs.map((r) => tx.get(r)));
    const ids = [...new Set(slot.filter((s) => s.exists()).map((s) => (s.data() as any).prenotazioneId as string))];
    const occupanti = await Promise.all(ids.map((id) => tx.get(doc(db, COLLEZIONE_OCCUPAZIONE, id))));
    const occupata = occupanti.some((s) => {
      const p = s.data() as any;
      return s.exists() && p.stato !== 'Rifiutata' && p.data === dati.data && p.aulaId === dati.aulaId && fasceSovrapposte(p.fasce, dati.fasce);
    });
    if (occupata) return null;
    tx.set(nuovaRef, dati);
    tx.set(doc(db, COLLEZIONE_OCCUPAZIONE, nuovaRef.id), occupazioneDa(dati));
    slotRefs.forEach((r) => tx.set(r, { prenotazioneId: nuovaRef.id }));
    return nuovaRef.id;
  });
}

export type EsitoDecisione = 'ok' | 'conflitto' | 'non_trovata' | 'gia_decisa';

/** Approva o rifiuta una richiesta ancora "In attesa". Non approva se l'aula ha già un'altra prenotazione approvata. */
export async function decidiPrenotazione(
  db: Firestore,
  prenotazione: { id: string; aulaId?: string; data: string; fasce?: string[] },
  nuovoStato: 'Approvata' | 'Rifiutata'
): Promise<EsitoDecisione> {
  if (nuovoStato === 'Approvata' && prenotazione.aulaId) {
    const altre = await prenotazioniDelGiorno(db, 'prenotazioni', prenotazione.aulaId, prenotazione.data);
    if (altre.some((p) => p.id !== prenotazione.id && p.stato === 'Approvata' && fasceSovrapposte(p.fasce, prenotazione.fasce))) {
      return 'conflitto';
    }
  }
  const ref = doc(db, 'prenotazioni', prenotazione.id);
  return runTransaction(db, async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists()) return 'non_trovata';
    if ((snap.data() as any).stato !== 'In attesa') return 'gia_decisa';
    tx.update(ref, { stato: nuovoStato });
    tx.set(doc(db, COLLEZIONE_OCCUPAZIONE, ref.id), occupazioneDa({ ...snap.data(), stato: nuovoStato }));
    return 'ok';
  });
}

/**
 * Elimina prenotazioni e orari occupati insieme. Chi non gestisce può eliminare solo le proprie, a gruppi
 * piccoli: le regole controllano ogni prenotazione e possono leggere al massimo 20 documenti per volta.
 */
export async function eliminaPrenotazioni(db: Firestore, ids: string[], gestisce: boolean): Promise<void> {
  const passo = gestisce ? 200 : 8;
  for (let i = 0; i < ids.length; i += passo) {
    const gruppo = writeBatch(db);
    ids.slice(i, i + passo).forEach((id) => {
      gruppo.delete(doc(db, 'prenotazioni', id));
      gruppo.delete(doc(db, COLLEZIONE_OCCUPAZIONE, id));
    });
    await gruppo.commit();
  }
}

/** Blocchi di un'aula decisi da chi la gestisce (un documento per giorno). */
export async function creaBlocchiAula(db: Firestore, blocchi: any[]): Promise<void> {
  for (let i = 0; i < blocchi.length; i += 200) {
    const gruppo = writeBatch(db);
    blocchi.slice(i, i + 200).forEach((b) => {
      const ref = doc(collection(db, 'prenotazioni'));
      gruppo.set(ref, b);
      gruppo.set(doc(db, COLLEZIONE_OCCUPAZIONE, ref.id), occupazioneDa(b));
    });
    await gruppo.commit();
  }
}

/**
 * Corregge gli orari occupati da oggi in poi se non corrispondono alle prenotazioni (es. un telefono con la
 * versione precedente). Lo fa l'app di chi gestisce, all'apertura. Le prenotazioni non vengono toccate.
 */
export const allineaOccupazione = (db: Firestore, dal: string) => allineaCopia(db, 'prenotazioni', COLLEZIONE_OCCUPAZIONE, dal, occupazioneDa);

/** Rende la copia senza nomi uguale agli originali con data da `dal` in poi. Gli originali non vengono toccati. */
export async function allineaCopia(db: Firestore, originali: string, copia: string, dal: string, estrai: (dati: any) => any): Promise<number> {
  const leggi = async (nome: string) =>
    new Map((await getDocsFromServer(query(collection(db, nome), where('data', '>=', dal)))).docs.map((d) => [d.id, d.data() as any]));
  const [vere, copie] = await Promise.all([leggi(originali), leggi(copia)]);
  const uguali = (p: any, c: any) => Object.entries(estrai(p)).every(([k, v]) => JSON.stringify(v ?? null) === JSON.stringify(c[k] ?? null));
  const daVedere = [...new Set([...vere.keys(), ...copie.keys()])].filter((id) => {
    const p = vere.get(id);
    const c = copie.get(id);
    return !p || !c || !uguali(p, c);
  });
  for (const id of daVedere) {
    // Riletto in transazione: nel frattempo la prenotazione può essere cambiata.
    await runTransaction(db, async (tx) => {
      const p = await tx.get(doc(db, originali, id));
      const ref = doc(db, copia, id);
      if (p.exists()) tx.set(ref, estrai(p.data()));
      else tx.delete(ref);
    });
  }
  return daVedere.length;
}
