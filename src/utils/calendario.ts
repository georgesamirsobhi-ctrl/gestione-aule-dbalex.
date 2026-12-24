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
