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
} from 'firebase/firestore';

export const COLLEZIONE_SLOT = 'prenotazioniSlot';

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

async function prenotazioniDelGiorno(db: Firestore, aulaId: string, data: string) {
  const snap = await getDocsFromServer(
    query(collection(db, 'prenotazioni'), where('aulaId', '==', aulaId), where('data', '==', data))
  );
  return snap.docs.map((d) => ({ id: d.id, ...(d.data() as any) }));
}

/** Crea la prenotazione se l'aula è libera. Restituisce l'id, o null se nel frattempo è stata occupata. */
export async function creaPrenotazioneAula(
  db: Firestore,
  dati: { aulaId: string; data: string; fasce: string[]; [campo: string]: any }
): Promise<string | null> {
  const esistenti = await prenotazioniDelGiorno(db, dati.aulaId, dati.data);
  if (esistenti.some((p) => p.stato !== 'Rifiutata' && fasceSovrapposte(p.fasce, dati.fasce))) return null;

  const nuovaRef = doc(collection(db, 'prenotazioni'));
  const slotRefs = dati.fasce.map((f) => doc(db, COLLEZIONE_SLOT, idSlot(dati.aulaId, dati.data, f)));
  return runTransaction(db, async (tx) => {
    // Prima tutte le letture, poi le scritture (richiesto da Firestore).
    const slot = await Promise.all(slotRefs.map((r) => tx.get(r)));
    const ids = [...new Set(slot.filter((s) => s.exists()).map((s) => (s.data() as any).prenotazioneId as string))];
    const occupanti = await Promise.all(ids.map((id) => tx.get(doc(db, 'prenotazioni', id))));
    const occupata = occupanti.some((s) => {
      const p = s.data() as any;
      return s.exists() && p.stato !== 'Rifiutata' && p.data === dati.data && p.aulaId === dati.aulaId && fasceSovrapposte(p.fasce, dati.fasce);
    });
    if (occupata) return null;
    tx.set(nuovaRef, dati);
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
    const altre = await prenotazioniDelGiorno(db, prenotazione.aulaId, prenotazione.data);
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
    return 'ok';
  });
}
