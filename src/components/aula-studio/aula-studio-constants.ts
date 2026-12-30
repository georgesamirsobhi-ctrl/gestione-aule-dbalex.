// ============================================================================
// AULA STUDIO — costanti condivise (nomi collection Firestore, id aule, ruoli).
// ============================================================================

/** Nomi delle collection Firestore dedicate al modulo Aula Studio. */
export const COLLEZIONI_AULA_STUDIO = {
  CONFIG: 'aulaStudioConfig',
  PRENOTAZIONI: 'aulaStudioPrenotazioni',
  /** Posti occupati e lista d'attesa, senza nomi: li leggono tutti. Stesso id della prenotazione. */
  POSTI: 'aulaStudioPosti',
  SANZIONI: 'aulaStudioSanzioni',
  BLOCCHI: 'aulaStudioBlocchi',
  /** Contatori "posti confermati" per aula/giorno/fascia — vedi chiaveContatorePosti in aula-studio-data.ts. */
  CONTATORI: 'aulaStudioContatori',
  /** Richieste di turno degli insegnanti (assistenza volontaria in Aula Studio). */
  TURNI: 'aulaStudioTurni',
  /** Aule del modulo Aula Studio (gestibili: aggiunta, riordino, rinomina IT/AR, tipo scuola). */
  AULE: 'aulaStudioAule',
} as const;

/** Minuti di anticipo entro cui una fascia diventa "sbloccata" (azioni consentite) rispetto al suo orario di inizio. */
export const MINUTI_ANTICIPO_SBLOCCO_FASCIA = 5;

/** Id stabili delle due aule Aula Studio iniziali, usati come chiave di aulaStudioConfig e come aulaId sulle prenotazioni. */
export const AULA_STUDIO_MEDIE_ID = 'aula-studio-medie';
export const AULA_STUDIO_IPI_ID = 'aula-studio-ipi';

/**
 * Id del documento "generale" nella collection aulaStudioConfig, separato dai
 * documenti di config per singola aula (che usano come id l'id dell'aula):
 * contiene solo gli interruttori prenotazioni attive/sospese per tipo scuola
 * (prenotazioniAttiveMedie/prenotazioniAttiveIpi). Non collide con gli id
 * delle aule, che sono id Firestore auto-generati (tranne le 2 di semina,
 * comunque diversi da questa stringa).
 */
export const AULA_STUDIO_CONFIG_GENERALE_ID = 'generale';

/**
 * Dati di semina (usati una sola volta, alla prima apertura del modulo, per creare
 * i documenti iniziali nella collection aulaStudioAule se è vuota). Da lì in poi le
 * aule sono gestite dal gestore (aggiunta, riordino, rinomina IT/AR) tramite
 * useAulaStudioAule/aggiungiAulaStudioAula in aula-studio-data.ts — questo array
 * NON va più usato direttamente dai componenti.
 */
export const AULE_STUDIO_SEED = [
  { id: AULA_STUDIO_MEDIE_ID, nome: 'Aula Studio Medie', nomeAr: 'قاعة دراسة الإعدادية', tipoScuola: 'medie' as const },
  { id: AULA_STUDIO_IPI_ID, nome: 'Aula Studio IPI', nomeAr: 'قاعة دراسة المعهد الصناعي', tipoScuola: 'ipi' as const },
];

export const SEZIONE_AULA_STUDIO = 'Aula Studio';

/**
 * Ruoli che di default possono gestire l'Aula Studio (appello, pallini, sanzioni,
 * impostazioni): Gestore, Preside S. Base, Preside IPI, Vice Preside IPI,
 * Segreteria IPI, Segreteria S. Base. Resta comunque sovrascrivibile dalla
 * tabella permessi esistente (Impostazioni Avanzate), come tutti gli altri
 * permessi dell'app. Lo scope (quale aula può gestire ciascun ruolo) è deciso
 * separatamente da aulaStudioTipoScuolaConsentito.
 */
export function puoGestireAulaStudio(ruolo: string): boolean {
  return (
    ruolo === 'gestore' ||
    ruolo === 'presideAbm' ||
    ruolo === 'presideIpi' ||
    ruolo === 'vicePresideIpi' ||
    ruolo === 'segreteria' ||
    ruolo === 'segreteriaSBase' ||
    ruolo === RUOLO_ASSISTENTE_AULA_STUDIO_IPI ||
    ruolo === RUOLO_ASSISTENTE_AULA_STUDIO_MEDIE
  );
}

/**
 * Ruoli dedicati alla sola gestione di Aula Studio (lista prenotazioni, appello,
 * turni insegnanti, impostazioni), ciascuno limitato alla propria scuola tramite
 * aulaStudioTipoScuolaConsentito. Non hanno altri permessi nell'app.
 */
export const RUOLO_ASSISTENTE_AULA_STUDIO_IPI = 'assistenteAulaStudioIpi';
export const RUOLO_ASSISTENTE_AULA_STUDIO_MEDIE = 'assistenteAulaStudioMedie';

/**
 * Eliminare un'aula di Aula Studio cancella di fatto il suo storico di riferimento:
 * resta riservato al Direttore. Aggiungere/rinominare/riordinare resta a chi
 * gestisce Aula Studio, limitato alle aule della propria scuola.
 */
export function puoEliminareAuleAulaStudio(ruolo: string): boolean {
  return ruolo === 'gestore';
}

/**
 * Tipo di scuola (Aula Studio) a cui un ruolo è limitato: 'medie' per Preside
 * S. Base e Segreteria S. Base, 'ipi' per Preside IPI, Vice Preside IPI e
 * Segreteria IPI. Restituisce null per i ruoli senza restrizione (Gestore):
 * vede e gestisce tutte le aule.
 */
export function aulaStudioTipoScuolaConsentito(ruolo: string): 'medie' | 'ipi' | null {
  if (ruolo === 'presideAbm' || ruolo === 'segreteriaSBase' || ruolo === RUOLO_ASSISTENTE_AULA_STUDIO_MEDIE) return 'medie';
  if (ruolo === 'presideIpi' || ruolo === 'vicePresideIpi' || ruolo === 'segreteria' || ruolo === RUOLO_ASSISTENTE_AULA_STUDIO_IPI) return 'ipi';
  return null;
}

/** Le 3 azioni disponibili al responsabile quando uno studente raggiunge 3 pallini nel semestre. */
export const AZIONI_TERZO_PALLINO = {
  BLOCCA: 'blocco',
  RIFIUTA: 'rifiuto',
  ALTRA_POSSIBILITA: 'altra_possibilita',
} as const;

export type AzioneTerzoPallino = (typeof AZIONI_TERZO_PALLINO)[keyof typeof AZIONI_TERZO_PALLINO];

/** Chiavi del registro attività (registraAttivita) usate dal modulo Aula Studio. */
export const TIPI_REGISTRO_AULA_STUDIO = {
  PRENOTAZIONE: 'aula_studio_prenotazione',
  CANCELLAZIONE: 'aula_studio_cancellazione',
  PROMOZIONE_WAITLIST: 'aula_studio_promozione_waitlist',
  AGGIUNTA_MANUALE: 'aula_studio_aggiunta_manuale',
  PRESENZA_AGGIORNATA: 'aula_studio_presenza_aggiornata',
  PALLINO_ROSSO: 'aula_studio_pallino_rosso',
  AZIONE_TERZO_PALLINO: 'aula_studio_azione_terzo_pallino',
  MODIFICA_CONFIG: 'aula_studio_modifica_config',
  PRENOTAZIONI_ATTIVE: 'aula_studio_prenotazioni_attive',
  RIMOZIONE_PALLINO: 'aula_studio_rimozione_pallino',
  RICHIESTA_TURNO: 'aula_studio_richiesta_turno',
  CONFERMA_TURNO: 'aula_studio_conferma_turno',
  RIFIUTO_TURNO: 'aula_studio_rifiuto_turno',
  SCADENZA_TURNO: 'aula_studio_scadenza_turno',
  GESTIONE_AULE: 'aula_studio_gestione_aule',
} as const;
