// Regole e testi usati anche dal server (api/notifica.js). Il server non sa leggere TypeScript:
// `npm run server:regole` ne crea la copia in api/_condiviso/regole.js, e una prova
// (tests/unita/server.test.ts) fallisce se la copia resta indietro.
import { aulaStudioTipoScuolaConsentito, puoGestireAulaStudio } from '@/components/aula-studio/aula-studio-constants';
import { t } from '@/i18n/testi';
import { puoApprovarePrenotazioni, puoConfermareInsegnanti, puoGestireManutenzione, RUOLI_TIPO_SEGRETERIA } from '@/utils/permessi';
import {
  annoClasse, aulaPassaATevtDopoLimite, chiaveDaNomeSezione, chiaveSezione, oraInizioDaFasce, puoApprovareRuolo,
  RUOLI_CON_AMBITO_APPROVAZIONE,
} from '@/utils/regole-approvazione';

export { annoClasse, aulaStudioTipoScuolaConsentito, chiaveSezione, puoApprovarePrenotazioni, puoConfermareInsegnanti, puoGestireAulaStudio, puoGestireManutenzione, RUOLI_TIPO_SEGRETERIA, t };

/** Permesso effettivo: la scelta del Direttore sul singolo utente, altrimenti il ruolo. */
export function haPermesso(utente: any, chiave: string, perRuolo: (ruolo: any) => boolean): boolean {
  if (!utente) return false;
  const scelta = utente.permessiSovrascritti?.[chiave];
  return scelta === undefined || scelta === null ? perRuolo(utente.role) : scelta === true;
}

/** Reparto, anno e orario di una prenotazione: decidono chi può approvarla. */
export function contestoPrenotazione(aula: any, sezione: string | undefined, fasce: string[] | undefined, sezioni: any[]) {
  return {
    sezione: chiaveDaNomeSezione(aula?.sezione || sezione, sezioni),
    anno: aula?.anno ?? null,
    oraInizio: oraInizioDaFasce(fasce),
    passaATevt: aulaPassaATevtDopoLimite(aula),
  };
}

export function puoApprovare(utente: any, contesto: ReturnType<typeof contestoPrenotazione>): boolean {
  if (!haPermesso(utente, 'puoApprovarePrenotazioni', puoApprovarePrenotazioni)) return false;
  if (RUOLI_CON_AMBITO_APPROVAZIONE.includes(utente.role)) return puoApprovareRuolo(utente.role, contesto);
  return true; // ruolo fuori dalle regole ma con il permesso concesso a mano
}
