// Avvisi agli altri utenti (campanella + notifica sul telefono). Li invia il server (api/notifica.js):
// l'app comunica solo cosa è successo e non ha bisogno di leggere i dati degli altri.
import { getAuth } from 'firebase/auth';

export type EventoAvviso =
  | 'nuova_prenotazione' | 'esito_prenotazione'
  | 'nuova_segnalazione' | 'stato_segnalazione'
  | 'richiesta_insegnante' | 'esito_insegnante'
  | 'richiesta_turno' | 'esito_turno' | 'promozione_aula_studio';

const inProva = typeof __DEV__ !== 'undefined' && __DEV__ && process.env.EXPO_PUBLIC_EMULATORI === '1';
const URL_AVVISI = inProva ? 'http://127.0.0.1:8086/api/notifica' : 'https://gestione-aule-dbalex.vercel.app/api/notifica';

/** Non fallisce mai: l'azione dell'utente è già salvata, un avviso non partito non deve farla sembrare persa. */
export async function inviaAvviso(evento: EventoAvviso, id?: string | null): Promise<void> {
  for (let tentativo = 0; tentativo < 2; tentativo++) {
    try {
      const token = await getAuth().currentUser?.getIdToken();
      if (!token) return;
      const risposta = await fetch(URL_AVVISI, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ evento, id }),
        keepalive: true, // parte anche se si chiude subito la pagina
      });
      if (risposta.ok) return;
      console.warn('Avviso non inviato:', evento, risposta.status);
      if (risposta.status < 500) return;
    } catch (e) {
      console.warn('Avviso non inviato:', evento, e);
    }
  }
}
