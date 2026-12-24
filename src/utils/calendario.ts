/** Settimane di un mese (AAAA-MM) da lunedì a domenica; null = casella fuori dal mese. */
export function caselleMese(annoMese: string): (string | null)[][] {
  const [anno, mese] = annoMese.split('-').map(Number);
  const vuotePrima = (new Date(anno, mese - 1, 1).getDay() + 6) % 7;
  const giorni = new Date(anno, mese, 0).getDate();
  const caselle: (string | null)[] = Array(vuotePrima).fill(null);
  for (let g = 1; g <= giorni; g++) caselle.push(`${annoMese}-${String(g).padStart(2, '0')}`);
  while (caselle.length % 7) caselle.push(null);
  return Array.from({ length: caselle.length / 7 }, (_, i) => caselle.slice(i * 7, i * 7 + 7));
}

const GIORNO_MASSIMO = 52;
const GIORNO_MINIMO = 34; // sotto questa misura diventa difficile toccare il giorno giusto
export const SPAZIO_SETTIMANE = 6;

/** Altezza dei giorni perché le settimane entrino nello spazio lasciato libero dal resto della pagina. */
export function altezzaGiornoPer(spazio: number, resto: number, settimane: number): number {
  if (!spazio || !settimane) return GIORNO_MASSIMO;
  const libera = Math.floor((spazio - resto - (settimane - 1) * SPAZIO_SETTIMANE) / settimane);
  return Math.min(GIORNO_MASSIMO, Math.max(GIORNO_MINIMO, libera));
}
