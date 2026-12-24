// Riepilogo in cima alla Home: le mie prossime prenotazioni.
import { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { dataLocale } from '@/utils/date-app';
import { dataArabo, numArabo } from '@/utils/numeri-arabo';

interface Props {
  lang: 'it' | 'ar';
  isRTL: boolean;
  colors: Record<string, string>;
  emailUtente?: string | null;
  prenotazioni: any[];
  nomeAula: (nome: string) => string;
}

export function HomeRiepilogo({ lang, isRTL, colors, emailUtente, prenotazioni, nomeAula }: Props) {
  // Si aggiorna ogni minuto: "adesso" deve restare vero anche se la pagina è aperta da un'ora.
  const [adesso, setAdesso] = useState(() => new Date());
  useEffect(() => {
    const timer = setInterval(() => setAdesso(new Date()), 60000);
    return () => clearInterval(timer);
  }, []);

  const ar = lang === 'ar';
  const s = creaStili(colors, isRTL);
  const oggi = dataLocale(adesso);
  const ora = `${String(adesso.getHours()).padStart(2, '0')}:${String(adesso.getMinutes()).padStart(2, '0')}`;
  const fineDi = (p: any) => (p.fasce || []).map((f: string) => f.split('-')[1] || '').sort().pop() || '';
  const inizioDi = (p: any) => [...(p.fasce || [])].sort()[0] || '';

  const mie = prenotazioni
    .filter((p) => p.utenteEmail === emailUtente && !p.bloccoGestore && p.stato !== 'Rifiutata' && (p.data > oggi || (p.data === oggi && fineDi(p) > ora)))
    .sort((a, b) => (a.data + inizioDi(a)).localeCompare(b.data + inizioDi(b)))
    .slice(0, 3);

  if (mie.length === 0) return null;
  return (
    <View style={s.contenitore}>
      <View style={s.scheda}>
        <Text style={s.titolo} accessibilityRole="header">{ar ? 'حجوزاتي القادمة' : 'Le mie prossime prenotazioni'}</Text>
        {mie.map((p) => {
          const approvata = p.stato === 'Approvata';
          return (
            <View key={p.id} style={s.riga}>
              <View style={s.rigaTesto}>
                <Text style={s.nome}>{nomeAula(p.aulaNome)}</Text>
                <Text style={s.dettaglio}>
                  {p.data === oggi ? (ar ? 'اليوم' : 'Oggi') : dataArabo(p.data.split('-').reverse().join('/'), lang)} · {numArabo((p.fasce || []).join(', '), lang)}
                </Text>
              </View>
              <Text style={[s.stato, { color: approvata ? colors.success : colors.warning, borderColor: approvata ? colors.success : colors.warning }]}>
                {approvata ? (ar ? 'مؤكد' : 'Approvata') : (ar ? 'قيد الانتظار' : 'In attesa')}
              </Text>
            </View>
          );
        })}
      </View>
    </View>
  );
}

const creaStili = (colors: Record<string, string>, isRTL: boolean) => {
  // Sul sito la direzione arriva già dalla pagina; il testo va comunque allineato.
  const allinea = isRTL ? ('right' as const) : ('left' as const);
  return StyleSheet.create({
    contenitore: { gap: 12, marginBottom: 16 },
    scheda: { backgroundColor: colors.surface, borderRadius: 12, borderWidth: 1, borderColor: colors.border, padding: 14 },
    titolo: { color: colors.textMain, fontSize: 16, fontWeight: '700', marginBottom: 10, textAlign: allinea },
    riga: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 8, borderTopWidth: 1, borderColor: colors.border },
    rigaTesto: { flex: 1 },
    nome: { color: colors.textMain, fontSize: 14, fontWeight: '600', textAlign: allinea },
    dettaglio: { color: colors.textMuted, fontSize: 13, fontWeight: '400', marginTop: 2, textAlign: allinea },
    stato: { fontSize: 12, fontWeight: '700', borderWidth: 1, borderRadius: 20, paddingHorizontal: 10, paddingVertical: 3 },
  });
};
