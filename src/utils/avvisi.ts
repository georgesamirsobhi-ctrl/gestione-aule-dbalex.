import { Alert, Platform } from 'react-native';

/** Avviso semplice, uguale su sito e app. */
export const mostraAlert = (titolo: string, messaggio: string) => {
  if (Platform.OS === 'web') alert(`${titolo ? titolo + '\n' : ''}${messaggio}`);
  else Alert.alert(titolo, messaggio);
};

/** Dice all'utente, con parole semplici, che un'operazione non è riuscita. Il dettaglio tecnico va solo nella console. */
export const avvisaErrore = (contesto: string, e: any, lang: string) => {
  console.error(`${contesto}:`, e);
  const ar = lang === 'ar';
  const messaggio =
    e?.code === 'permission-denied'
      ? ar ? 'ليست لديك صلاحية لهذه العملية.' : 'Non hai il permesso per questa operazione.'
      : ar ? 'لم تتم العملية. تحقق من الاتصال بالإنترنت وحاول مرة أخرى.' : 'Operazione non riuscita. Controlla la connessione e riprova.';
  mostraAlert(ar ? 'خطأ' : 'Errore', messaggio);
};
