import { useEffect, useState } from 'react';
import { Image, Linking, Modal, Platform, ScrollView, StyleSheet, Text, TouchableOpacity, useWindowDimensions, View } from 'react-native';

// Come avere l'app sul telefono (solo sul sito): QR dell'APK per Android e istruzioni per iPhone
// (Safari › Condividi › Aggiungi alla schermata Home), come nell'app dell'oratorio.

type Lingua = 'it' | 'ar';
type Dispositivo = 'computer' | 'android' | 'iphone' | 'installata';

const SITO_URL = 'https://gestione-aule-dbalex.vercel.app';
const CHIAVE_STRISCIA_CHIUSA = 'guidaIphoneChiusa';

const qrUrl = (testo: string) => `https://api.qrserver.com/v1/create-qr-code/?size=260x260&data=${encodeURIComponent(testo)}`;

/** null finché non si sa (primo disegno della pagina, uguale per tutti) e sempre nell'app Android. */
function useDispositivo(): Dispositivo | null {
  const [dispositivo, setDispositivo] = useState<Dispositivo | null>(null);
  useEffect(() => {
    if (Platform.OS !== 'web' || typeof navigator === 'undefined') return;
    const ios = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    const daIcona = (navigator as any).standalone === true || window.matchMedia('(display-mode: standalone)').matches;
    setDispositivo(daIcona ? 'installata' : ios ? 'iphone' : /android/i.test(navigator.userAgent) ? 'android' : 'computer');
  }, []);
  return dispositivo;
}

/** Il simbolo «Condividi» di Safari (quadrato con la freccia in su), disegnato per riconoscerlo a colpo d'occhio. */
function SimboloCondividi() {
  return (
    <View style={stili.simbolo}>
      <View style={stili.simboloQuadro} />
      <View style={stili.simboloSfondo} />
      <View style={stili.simboloAsta} />
      <View style={stili.simboloPunta} />
    </View>
  );
}

function PassiIphone({ lang, conQr }: { lang: Lingua; conQr: boolean }) {
  const ar = lang === 'ar';
  const passi = [
    conQr
      ? ar ? 'امسح الرمز بكاميرا الآيفون وافتح الصفحة في Safari' : 'Inquadra il QR con la fotocamera e apri la pagina in Safari'
      : ar ? 'افتح هذه الصفحة في Safari' : 'Apri questa pagina in Safari',
    ar ? 'اضغط «مشاركة»' : 'Tocca «Condividi»',
    ar ? 'اختر «إضافة إلى الشاشة الرئيسية» ثم «إضافة»' : 'Scegli «Aggiungi alla schermata Home», poi «Aggiungi»',
    ar ? 'افتح DB ALEX من الأيقونة وسجّل الدخول' : "Apri DB ALEX dall'icona e accedi",
  ];
  return (
    <View style={stili.passi}>
      {passi.map((testo, i) => (
        <View key={i} style={[stili.passo, { flexDirection: 'row' }]}>
          <View style={stili.numero}>
            <Text style={stili.numeroTesto}>{ar ? '١٢٣٤'[i] : i + 1}</Text>
          </View>
          <View style={{ flex: 1 }}>
            <Text style={[stili.passoTesto, { textAlign: ar ? 'right' : 'left' }]}>{testo}</Text>
            {i === 1 && (
              <Text style={[stili.passoNota, { textAlign: ar ? 'right' : 'left' }]}>
                {ar ? 'إذا لم تجده، اضغط أولاً على ⋯' : 'Se non lo vedi, tocca prima ⋯'}
              </Text>
            )}
          </View>
          {i === 1 && <SimboloCondividi />}
        </View>
      ))}
    </View>
  );
}

function FinestraInstalla({ visibile, chiudi, lang, apkUrl, soloIphone }: { visibile: boolean; chiudi: () => void; lang: Lingua; apkUrl: string; soloIphone: boolean }) {
  const ar = lang === 'ar';
  const { width } = useWindowDimensions();
  const affiancati = !soloIphone && width >= 700;
  return (
    <Modal visible={visibile} transparent animationType="fade" onRequestClose={chiudi}>
      <View style={[stili.velo, { direction: ar ? 'rtl' : 'ltr' }]}>
        <View style={[stili.finestra, { maxWidth: affiancati ? 680 : 360 }]}>
          <ScrollView contentContainerStyle={stili.contenuto}>
            <View style={affiancati ? stili.colonne : stili.colonnaUnica}>
              {!soloIphone && (
                <View style={affiancati ? stili.colonna : stili.blocco}>
                  <Text style={stili.titolo}>Android</Text>
                  <Image source={{ uri: qrUrl(apkUrl) }} style={stili.qr} accessibilityLabel={ar ? 'رمز تطبيق أندرويد' : "QR dell'app Android"} />
                  <Text style={stili.nota}>
                    {ar ? 'امسح الرمز بهاتف الأندرويد لتحميل التطبيق. الرمز صالح دائمًا.' : "Inquadra il QR con il telefono Android per scaricare l'app. È sempre valido."}
                  </Text>
                </View>
              )}
              {!soloIphone && <View style={affiancati ? stili.divisoreVerticale : stili.divisore} />}
              <View style={affiancati ? stili.colonna : stili.blocco}>
                <Text style={stili.titolo}>{soloIphone ? (ar ? 'أضف التطبيق إلى الآيفون' : "Aggiungi l'app all'iPhone") : 'iPhone'}</Text>
                {!soloIphone && <Image source={{ uri: qrUrl(SITO_URL) }} style={stili.qr} accessibilityLabel={ar ? 'رمز الموقع للآيفون' : 'QR del sito per iPhone'} />}
                <PassiIphone lang={lang} conQr={!soloIphone} />
              </View>
            </View>
            <TouchableOpacity accessibilityRole="button" style={stili.chiudi} onPress={chiudi}>
              <Text style={stili.chiudiTesto}>{ar ? 'إغلاق' : 'Chiudi'}</Text>
            </TouchableOpacity>
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

/** Riquadro nella pagina di accesso. Su Android scarica l'APK, su iPhone mostra i passi, sul computer mostra tutti e due. */
export function RiquadroInstallaApp({ lang, colors, apkUrl }: { lang: Lingua; colors: Record<string, string>; apkUrl: string }) {
  const dispositivo = useDispositivo();
  const [aperta, setAperta] = useState(false);
  if (!dispositivo || dispositivo === 'installata') return null;
  const ar = lang === 'ar';
  const testi = {
    android: ar ? ['تفضل التطبيق؟ حمّله لنظام أندرويد', '📱 تحميل تطبيق أندرويد (.apk)'] : ["Preferisci l'app? Scaricala per Android", '📱 Scarica app Android (.apk)'],
    iphone: ar ? ['تفضل التطبيق؟ أضفه إلى الآيفون', '📱 كيفية الإضافة إلى الآيفون'] : ["Preferisci l'app? Aggiungila all'iPhone", "📱 Come averla sull'iPhone"],
    computer: ar ? ['تفضل التطبيق على هاتفك؟', '📱 تطبيق أندرويد وآيفون'] : ["Preferisci l'app sul telefono?", '📱 App per Android e iPhone'],
  }[dispositivo];
  return (
    <>
      <TouchableOpacity accessibilityRole="button"
        style={[stili.riquadro, { backgroundColor: colors.surfaceAlt, borderColor: colors.primary }]}
        onPress={() => (dispositivo === 'android' ? Linking.openURL(apkUrl) : setAperta(true))}
      >
        <Text style={[stili.riquadroTitolo, { color: colors.textMuted }]}>{testi[0]}</Text>
        <Text style={[stili.riquadroPulsante, { color: colors.accento }]}>{testi[1]}</Text>
      </TouchableOpacity>
      <FinestraInstalla visibile={aperta} chiudi={() => setAperta(false)} lang={lang} apkUrl={apkUrl} soloIphone={dispositivo === 'iphone'} />
    </>
  );
}

/** Dentro l'app, per chi la usa in Safari su iPhone: invito ad aggiungerla alla Home. Chiuso una volta, non torna. */
export function StrisciaIphone({ lang, colors, apkUrl }: { lang: Lingua; colors: Record<string, string>; apkUrl: string }) {
  const dispositivo = useDispositivo();
  const [chiusa, setChiusa] = useState(true);
  const [aperta, setAperta] = useState(false);
  useEffect(() => {
    if (Platform.OS !== 'web') return;
    try {
      setChiusa(window.localStorage.getItem(CHIAVE_STRISCIA_CHIUSA) === '1');
    } catch {
      setChiusa(false);
    }
  }, []);
  if (dispositivo !== 'iphone' || chiusa) return null;
  const ar = lang === 'ar';
  const chiudiPerSempre = () => {
    setChiusa(true);
    try {
      window.localStorage.setItem(CHIAVE_STRISCIA_CHIUSA, '1');
    } catch {}
  };
  return (
    <View style={[stili.striscia, { backgroundColor: colors.surfaceAlt, borderColor: colors.primary }]}>
      <TouchableOpacity accessibilityRole="button" style={stili.strisciaTocco} onPress={() => setAperta(true)}>
        <Text style={[stili.strisciaTesto, { color: colors.textMain, textAlign: ar ? 'right' : 'left' }]}>
          {ar ? 'أضف DB ALEX إلى الشاشة الرئيسية للآيفون' : "Aggiungi DB ALEX alla schermata Home dell'iPhone"}{' '}
          <Text style={{ color: colors.accento, fontWeight: '700' }}>{ar ? 'كيف؟' : 'Come si fa'}</Text>
        </Text>
      </TouchableOpacity>
      <TouchableOpacity accessibilityRole="button" style={stili.strisciaChiudi} onPress={chiudiPerSempre} accessibilityLabel={ar ? 'إغلاق' : 'Chiudi'}>
        <Text style={{ color: colors.textMuted, fontSize: 16 }}>✕</Text>
      </TouchableOpacity>
      <FinestraInstalla visibile={aperta} chiudi={() => setAperta(false)} lang={lang} apkUrl={apkUrl} soloIphone />
    </View>
  );
}

const BLU_SAFARI = '#0A6CFF';

const stili = StyleSheet.create({
  velo: { flex: 1, backgroundColor: 'rgba(0,0,0,0.6)', alignItems: 'center', justifyContent: 'center', padding: 16 },
  finestra: { width: '100%', maxHeight: '100%', backgroundColor: '#FFFFFF', borderRadius: 16, overflow: 'hidden' },
  contenuto: { padding: 20 },
  colonne: { flexDirection: 'row', gap: 20 },
  colonna: { flex: 1, alignItems: 'center' },
  colonnaUnica: { gap: 18 },
  blocco: { alignItems: 'center' },
  divisoreVerticale: { width: 1, backgroundColor: '#E5E5E5' },
  divisore: { height: 1, backgroundColor: '#E5E5E5' },
  titolo: { fontSize: 18, fontWeight: '700', color: '#1A1A1A', marginBottom: 14, textAlign: 'center' },
  qr: { width: 190, height: 190, marginBottom: 14 },
  nota: { fontSize: 14, lineHeight: 20, color: '#444444', textAlign: 'center' },
  passi: { width: '100%', gap: 12 },
  passo: { alignItems: 'center', gap: 10 },
  numero: { width: 26, height: 26, borderRadius: 13, backgroundColor: '#C9A227', alignItems: 'center', justifyContent: 'center' },
  numeroTesto: { color: '#111827', fontWeight: '700', fontSize: 13 },
  passoTesto: { fontSize: 14, lineHeight: 20, color: '#1A1A1A' },
  passoNota: { fontSize: 12, lineHeight: 18, color: '#666666' },
  simbolo: { width: 26, height: 30, alignItems: 'center' },
  simboloQuadro: { position: 'absolute', bottom: 2, width: 20, height: 18, borderWidth: 2, borderColor: BLU_SAFARI, borderRadius: 6 },
  simboloSfondo: { position: 'absolute', top: 9, width: 8, height: 4, backgroundColor: '#FFFFFF' },
  simboloAsta: { position: 'absolute', top: 3, width: 2, height: 17, backgroundColor: BLU_SAFARI },
  simboloPunta: { position: 'absolute', top: 3, width: 8, height: 8, borderTopWidth: 2, borderLeftWidth: 2, borderColor: BLU_SAFARI, transform: [{ rotate: '45deg' }] },
  chiudi: { alignSelf: 'center', marginTop: 16, paddingVertical: 10, paddingHorizontal: 24 },
  chiudiTesto: { color: '#555555', fontSize: 15, fontWeight: '600' },
  riquadro: { borderWidth: 1, borderRadius: 12, padding: 14, alignItems: 'center', marginBottom: 20 },
  riquadroTitolo: { fontSize: 13, marginBottom: 8, textAlign: 'center' },
  riquadroPulsante: { fontSize: 15, fontWeight: '700', textAlign: 'center' },
  striscia: { flexDirection: 'row', alignItems: 'center', borderBottomWidth: 1 },
  strisciaTocco: { flex: 1, paddingVertical: 11, paddingHorizontal: 14 },
  strisciaTesto: { fontSize: 13, lineHeight: 19 },
  strisciaChiudi: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
});
