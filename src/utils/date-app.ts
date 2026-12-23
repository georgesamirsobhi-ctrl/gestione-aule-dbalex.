// Date come 'AAAA-MM-GG' nel fuso orario del dispositivo.
// Mai usare toISOString().split('T')[0] per un giorno di calendario: converte in UTC e, con
// Italia ed Egitto (UTC+1/+2/+3), la mezzanotte locale diventa il GIORNO PRIMA.

const dueCifre = (n: number) => String(n).padStart(2, '0');

/** 'AAAA-MM-GG' del giorno locale (di base: oggi). */
export function dataLocale(d: Date = new Date()): string {
  return `${d.getFullYear()}-${dueCifre(d.getMonth() + 1)}-${dueCifre(d.getDate())}`;
}

/** Giorni da inizio a fine (compresi), ogni `passo` giorni, al massimo `massimo` date. */
export function elencoGiorni(inizio: Date | string, fine: string, passo: number, massimo: number): string[] {
  const risultato: string[] = [];
  if (!fine) return risultato;
  const [a, m, g] = (typeof inizio === 'string' ? inizio : dataLocale(inizio)).split('-').map(Number);
  // Mezzogiorno: al riparo dai cambi di ora legale.
  const corrente = new Date(a, m - 1, g, 12);
  while (dataLocale(corrente) <= fine && risultato.length < massimo) {
    risultato.push(dataLocale(corrente));
    corrente.setDate(corrente.getDate() + passo);
  }
  return risultato;
}

/** Una data a settimana, fino alla data di fine compresa (al massimo 104). */
export const generaDateRipetizione = (inizio: Date | string, fine: string) => elencoGiorni(inizio, fine, 7, 104);
