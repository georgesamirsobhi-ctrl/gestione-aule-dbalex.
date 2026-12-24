// Calendario di un mese a settimane (lunedì–domenica), usato da Calendario e Gestione Prenotazioni.
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';

import { dataLocale } from '@/utils/date-app';
import { numArabo } from '@/utils/numeri-arabo';
import { caselleMese, SPAZIO_SETTIMANE } from '@/utils/calendario';
import type { MisureCalendario } from '@/components/pagina-calendario';

const GIORNI = {
  it: ['Lun', 'Mar', 'Mer', 'Gio', 'Ven', 'Sab', 'Dom'],
  ar: ['إثنين', 'ثلاثاء', 'أربعاء', 'خميس', 'جمعة', 'سبت', 'أحد'],
};

/** Giorno da evidenziare: colore di sfondo e del testo, numero da mostrare e testo letto ad alta voce. */
export interface Evidenza { sfondo: string; testo: string; numero: number; descrizione: string }

interface Props {
  annoMese: string; // AAAA-MM
  lang: 'it' | 'ar';
  colors: Record<string, string>;
  /** I giorni senza evidenza restano neutri, così quelli da guardare spiccano. */
  evidenza: (giorno: string) => Evidenza | null;
  /** Sbiadisce i giorni già passati. */
  spegniPassati?: boolean;
  onGiorno: (giorno: string) => void;
  /** Date dalla pagina, per far entrare il mese intero nello schermo. */
  misure: MisureCalendario;
}

export function CalendarioMese({ annoMese, lang, colors, evidenza, spegniPassati, onGiorno, misure }: Props) {
  const oggi = dataLocale(new Date());
  const s = creaStili(colors);
  const settimane = caselleMese(annoMese);
  return (
    <View style={s.contenitore}>
      <View style={s.settimana}>
        {GIORNI[lang].map((g) => <Text key={g} style={s.nomeGiorno} numberOfLines={1}>{g}</Text>)}
      </View>
      <View style={s.settimane} onLayout={(e) => misure.onSettimane(e.nativeEvent.layout.height, settimane.length)}>
        {settimane.map((settimana, i) => (
          <View key={i} style={s.settimana}>
            {settimana.map((giorno, k) => {
              if (!giorno) return <View key={k} style={s.vuota} />;
              const ev = evidenza(giorno);
              const eOggi = giorno === oggi;
              const passato = !!spegniPassati && giorno < oggi;
              const numero = numArabo(Number(giorno.slice(8)), lang);
              return (
                <TouchableOpacity
                  key={giorno}
                  style={[s.giorno, { height: misure.altezzaGiorno }, ev && !passato && { backgroundColor: ev.sfondo, borderColor: ev.sfondo }, passato && s.passato, eOggi && s.oggi]}
                  onPress={() => onGiorno(giorno)}
                  accessibilityRole="button"
                  accessibilityLabel={[numero, eOggi ? (lang === 'ar' ? 'اليوم' : 'oggi') : '', ev?.descrizione].filter(Boolean).join(', ')}
                >
                  <Text style={[s.numero, ev && !passato && { color: ev.testo }, passato && { color: colors.textMuted, fontWeight: '400' }]}>{numero}</Text>
                  {ev && !passato
                    ? <Text style={[s.sotto, { color: ev.testo }]} numberOfLines={1}>{numArabo(ev.numero, lang)}</Text>
                    : eOggi && <Text style={[s.sotto, { color: colors.accento }]} numberOfLines={1}>{lang === 'ar' ? 'اليوم' : 'Oggi'}</Text>}
                </TouchableOpacity>
              );
            })}
          </View>
        ))}
      </View>
    </View>
  );
}

const creaStili = (colors: Record<string, string>) => StyleSheet.create({
  contenitore: { gap: 6, marginBottom: 4 },
  settimane: { gap: SPAZIO_SETTIMANE },
  settimana: { flexDirection: 'row', gap: 6 },
  nomeGiorno: { flex: 1, textAlign: 'center', color: colors.textMuted, fontSize: 12, fontWeight: '600', paddingBottom: 2 },
  vuota: { flex: 1 },
  giorno: {
    flex: 1, borderRadius: 10, borderWidth: 1, borderColor: colors.border,
    backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center',
  },
  passato: { backgroundColor: 'transparent' },
  oggi: { borderColor: colors.accento, borderWidth: 2 },
  numero: { color: colors.textMain, fontSize: 15, fontWeight: '700' },
  sotto: { fontSize: 12, fontWeight: '600' },
});
