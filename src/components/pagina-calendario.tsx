// Pagina con un calendario che sta ferma: i giorni si abbassano quanto basta perché il mese entri
// intero nello schermo. Si scorre solo se non basta (schermo molto basso, elenco lungo).
import { useState, type ReactNode } from 'react';
import { ScrollView, type StyleProp, type ViewStyle } from 'react-native';

import { altezzaGiornoPer } from '@/utils/calendario';

export interface MisureCalendario {
  altezzaGiorno: number;
  onSettimane: (altezza: number, quante: number) => void;
}

export function PaginaCalendario({ stile, children }: { stile: StyleProp<ViewStyle>; children: (misure: MisureCalendario) => ReactNode }) {
  const [spazio, setSpazio] = useState(0);
  const [contenuto, setContenuto] = useState(0);
  const [settimane, setSettimane] = useState({ altezza: 0, quante: 0 });
  // Il resto della pagina non dipende dall'altezza dei giorni: il calcolo non si rincorre.
  const altezzaGiorno = altezzaGiornoPer(spazio, contenuto - settimane.altezza, settimane.quante);
  return (
    <ScrollView
      contentContainerStyle={[stile, { paddingTop: 12, paddingBottom: 0 }]}
      scrollEnabled={contenuto > spazio + 1}
      bounces={false}
      overScrollMode="never"
      onLayout={(e) => setSpazio(e.nativeEvent.layout.height)}
      onContentSizeChange={(_larghezza, altezza) => setContenuto(altezza)}
    >
      {children({
        altezzaGiorno,
        onSettimane: (altezza, quante) => setSettimane((v) => (v.altezza === altezza && v.quante === quante ? v : { altezza, quante })),
      })}
    </ScrollView>
  );
}
