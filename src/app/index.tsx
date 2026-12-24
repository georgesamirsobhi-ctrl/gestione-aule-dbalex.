import Ionicons from '@expo/vector-icons/Ionicons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import DateTimePicker from '@react-native-community/datetimepicker';
import Constants from 'expo-constants';
import * as Device from 'expo-device';
import * as FileSystem from 'expo-file-system/legacy';
import * as LocalAuthentication from 'expo-local-authentication';
import { isRunningInExpoGo } from 'expo';
import * as Sharing from 'expo-sharing';
import { deleteApp, initializeApp } from 'firebase/app';
import {
  createUserWithEmailAndPassword,
  getAuth,
  onAuthStateChanged,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signOut
} from 'firebase/auth';
import { addDoc, arrayUnion, collection, deleteDoc, doc, getDoc, getDocs, getDocsFromServer, limit, onSnapshot, orderBy, query, setDoc, updateDoc, where, writeBatch } from 'firebase/firestore';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  AppState,
  Image,
  ImageBackground,
  KeyboardAvoidingView,
  Linking,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  useWindowDimensions,
  View
} from 'react-native';
// SafeAreaView deprecato in react-native core: usiamo quello di react-native-safe-area-context
// (già dipendenza del progetto per useSafeAreaInsets) per evitare il warning ed essere pronti
// alla rimozione futura da react-native.
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import * as XLSX from 'xlsx';
import { auth, db, firebaseConfig } from '../config/firebaseConfig';
import AulaStudioEsportaPanel from '@/components/aula-studio/aula-studio-esporta-panel';
import AulaStudioImpostazioni from '@/components/aula-studio/aula-studio-impostazioni';
import AulaStudioResponsabileView from '@/components/aula-studio/aula-studio-responsabile-view';
import AulaStudioStudentView from '@/components/aula-studio/aula-studio-student-view';
import AulaStudioTurniView from '@/components/aula-studio/aula-studio-turni-view';
import {
  puoGestireAulaStudio,
  RUOLO_ASSISTENTE_AULA_STUDIO_IPI,
  RUOLO_ASSISTENTE_AULA_STUDIO_MEDIE,
} from '@/components/aula-studio/aula-studio-constants';
import { salvaProfiloAulaStudio, useAulaStudioPrenotazioniAttive, salvaAulaStudioPrenotazioniAttive } from '@/components/aula-studio/aula-studio-data';
import ConfigWizard from '@/components/config-wizard/config-wizard';
import { BarraAggiornamentiApp, EditorVersioneApk } from '@/components/aggiornamenti-app';
import { HomeRiepilogo } from '@/components/home-riepilogo';
import { RiquadroInstallaApp, StrisciaIphone } from '@/components/installa-app';
import { fasceOrarieAuleComeStringhe, useFasceOrarieAule } from '@/components/config-wizard/config-wizard-fasce-aule-data';
import { useRegolePrenotazioneAule } from '@/components/config-wizard/config-wizard-regole-prenotazione-data';
import { numArabo, dataArabo } from '@/utils/numeri-arabo';
import { avvisaErrore, mostraAlert } from '@/utils/avvisi';
import { creaPrenotazioneAula, decidiPrenotazione, fasceSovrapposte } from '@/utils/prenotazioni-aule';
import {
  t,
} from '@/i18n/testi';
import {
  getDynamicStyles,
  getThemeColors,
  qrStyles,
} from '@/styles/stili-app';
import {
  dataLocale,
  elencoGiorni,
  generaDateRipetizione,
} from '@/utils/date-app';
import {
  etichettaRuolo,
  etichettaSezione,
  etichettaTipoGuasto,
  formattaDataOra,
  formattaMeseAnno,
  nomeGiornoSettimana,
} from '@/utils/etichette';
import {
  inviaNotificaPush,
  registraPushTokenDispositivo,
} from '@/utils/notifiche-push';
import {
  RIGHE_TABELLA_PERMESSI,
  RUOLI_TIPO_SEGRETERIA,
  RUOLI_TUTTI,
  deveCompletareProfilo,
  puoApprovarePrenotazioni,
  puoAssegnarePermessiRuoliPersonalizzati,
  puoConfermareInsegnanti,
  puoCreareRuoliPersonalizzati,
  puoEsportarePrenotazioniSegnalazioni,
  puoEsportareUtentiPrenotazioni,
  puoGestireAule,
  puoGestireClassi,
  puoGestireDominiEmail,
  puoGestireManuali,
  puoGestireManutenzione,
  puoGestireUtenti,
  puoModificareProfili,
  puoResettareDati,
  puoVedereManualiAmministrativi,
  puoVedereProfili,
  puoVedereRegistroAttivita,
} from '@/utils/permessi';
import { traduciNomeClasseAr } from '@/utils/nomi-classi';
import {
  annoClasse,
  approvazioneAutomatica,
  chiaveDaNomeSezione,
  chiaveSezione,
  oraInizioDaFasce,
  aulaPassaATevtDopoLimite,
  puoApprovareRuolo,
  RUOLI_CON_AMBITO_APPROVAZIONE,
} from '@/utils/regole-approvazione';

/** Divide "Nome Cognome" nel modo più ragionevole: ultima parola = cognome, il resto = nome. */
function separaNomeCognomeAulaStudio(nomeCompleto) {
  const parti = (nomeCompleto || '').trim().split(/\s+/).filter(Boolean);
  if (parti.length <= 1) return { nome: parti[0] || '', cognome: '' };
  return { nome: parti.slice(0, -1).join(' '), cognome: parti[parti.length - 1] };
}

// MODIFICATO: endpoint della funzione serverless (Vercel) che cancella
// DEFINITIVAMENTE un utente (Firebase Authentication + Firestore).
// Dopo il deploy su Vercel, se il dominio del progetto è diverso da quello
// di default, aggiorna qui l'URL.
const DELETE_USER_API_URL = 'https://gestione-aule-dbalex.vercel.app/api/delete-user';

// ---- SFONDI E LOGHI ----
const SFONDO_LOGIN = require('../../assets/sfondo-login.jpg');
const SFONDO_LOGIN_MOBILE = require('../../assets/sfondo-login-mobile.png');
const LOGO_WATERMARK = require('../../assets/logo-watermark.png');

// Link fisso: punta sempre all'ultima release pubblicata su GitHub,
// a patto che il nome del file APK resti identico ad ogni aggiornamento.
const APK_DOWNLOAD_URL = 'https://github.com/georgesamirsobhi-ctrl/gestione-aule-dbalex./releases/latest/download/application-46bc2bf2-a990-48d0-8dcb-51b876c7336a.apk';

// Guida interattiva IT/AR per studenti, insegnanti e utenti: pagina statica
// pubblicata sullo stesso sito (cartella /public del progetto), autonoma da
// Claude — chiunque abbia il link la apre senza bisogno di alcun account.
const GUIDA_UTENTI_URL = 'https://gestione-aule-dbalex.vercel.app/guida.html';

// Manuale amministrativo (IT/AR): il gestore può caricare/sostituire il file
// da Impostazioni → Manuali. MODIFICATO: salvato dentro Firestore (collezione
// "manuali", documenti "it"/"ar", contenuto codificato in base64) invece che
// su Firebase Storage — Storage richiede il piano a pagamento Blaze anche
// solo per essere attivato, Firestore invece resta nel piano gratuito Spark.
// Un singolo documento Firestore ha un limite di 1 MiB: con la codifica
// base64 (+33% circa) il file originale deve restare sotto MANUALE_MAX_BYTES.
// Se non è mai stato caricato nulla, si scarica invece la copia predefinita
// pubblicata insieme al sito (MANUALE_FALLBACK_URL).
const MANUALE_MAX_BYTES = 700 * 1024; // ~700 KB (margine sotto il limite di 1 MiB del documento Firestore)
const MANUALE_FALLBACK_URL = {
  it: 'https://gestione-aule-dbalex.vercel.app/manuali/manuale-amministrativo-it.pdf',
  ar: 'https://gestione-aule-dbalex.vercel.app/manuali/manuale-amministrativo-ar.pdf',
};

// ---- COSTANTI ESISTENTI ----
// Solo per la prima installazione (database vuoto). Le 4 sezioni fisse si riconoscono dalla chiave interna, non dal nome.
const SEZIONI_INIZIALI = ['Scuola Base', 'Scuola Professionale', 'TEVT', 'Comuni'];
// Le fasce orarie delle aule generali (FASCE_ORARIE, ex costante fissa) sono ora una
// configurazione condivisa modificabile da Impostazioni → Configurazione guidata: vedi
// l'hook useFasceOrarieAule chiamato dentro App(), che sostituisce questa costante.

const CATEGORIE_NOTIFICHE = {
  NUOVA_PRENOTAZIONE: 'nuova_prenotazione',
  ESITO_PRENOTAZIONE: 'esito_prenotazione',
  NUOVA_SEGNALAZIONE: 'nuova_segnalazione',
  INIZIO_LAVORO: 'inizio_lavoro',
  FINE_LAVORO: 'fine_lavoro',
  RICHIESTA_TURNO_AULA_STUDIO: 'richiesta_turno_aula_studio',
  ESITO_TURNO_AULA_STUDIO: 'esito_turno_aula_studio',
  RICHIESTA_INSEGNANTE: 'richiesta_insegnante'
};

const ETICHETTE_CATEGORIE = {
  it: {
    [CATEGORIE_NOTIFICHE.NUOVA_PRENOTAZIONE]: 'Nuova richiesta prenotazione',
    [CATEGORIE_NOTIFICHE.ESITO_PRENOTAZIONE]: 'Esito prenotazione (approvata/rifiutata)',
    [CATEGORIE_NOTIFICHE.NUOVA_SEGNALAZIONE]: 'Nuova segnalazione guasto',
    [CATEGORIE_NOTIFICHE.INIZIO_LAVORO]: 'Inizio lavoro (presa in carico)',
    [CATEGORIE_NOTIFICHE.FINE_LAVORO]: 'Fine lavoro (segnalazione risolta)',
    [CATEGORIE_NOTIFICHE.RICHIESTA_TURNO_AULA_STUDIO]: 'Nuova richiesta di turno Aula Studio',
    [CATEGORIE_NOTIFICHE.ESITO_TURNO_AULA_STUDIO]: 'Esito richiesta di turno Aula Studio',
    [CATEGORIE_NOTIFICHE.RICHIESTA_INSEGNANTE]: 'Nuova richiesta di conferma insegnante'
  },
  ar: {
    [CATEGORIE_NOTIFICHE.NUOVA_PRENOTAZIONE]: 'طلب حجز جديد',
    [CATEGORIE_NOTIFICHE.ESITO_PRENOTAZIONE]: 'نتيجة الحجز (موافقة/رفض)',
    [CATEGORIE_NOTIFICHE.NUOVA_SEGNALAZIONE]: 'بلاغ عطل جديد',
    [CATEGORIE_NOTIFICHE.INIZIO_LAVORO]: 'بدء العمل (استلام البلاغ)',
    [CATEGORIE_NOTIFICHE.FINE_LAVORO]: 'انتهاء العمل (تم حل البلاغ)',
    [CATEGORIE_NOTIFICHE.RICHIESTA_TURNO_AULA_STUDIO]: 'طلب مناوبة جديد في قاعة الدراسة',
    [CATEGORIE_NOTIFICHE.ESITO_TURNO_AULA_STUDIO]: 'نتيجة طلب المناوبة في قاعة الدراسة',
    [CATEGORIE_NOTIFICHE.RICHIESTA_INSEGNANTE]: 'طلب جديد لتأكيد معلم'
  }
};

const MESI_MASSIMI_PRENOTAZIONE = 2;
const MESI_MASSIMI_RIPETIZIONE = 12;

/** Elenco classi predefinite (modificabili in futuro da Segreteria/Direttore) */
const CLASSI_DISPONIBILI = [
  '1A','1B','1C','1D','1E',
  '2A','2B','2C','2D','2E',
  '3A','3B','3C','3D','3E',
  '4A','4B','4C','4D','4E',
  '5A','5B','5C','5D','5E'
];

/** Genera automaticamente gli anni scolastici da quest'anno a +5 anni */
const generaAnniScolastici = () => {
  const inizio = Number(annoScolasticoAttuale().split('-')[0]);
  return Array.from({ length: 6 }, (_, i) => `${inizio + i}-${inizio + i + 1}`);
};

/** Anno scolastico in corso: cambia ad agosto (a gennaio 2027 è ancora 2026-2027). */
const annoScolasticoAttuale = () => {
  const oggi = new Date();
  const inizio = oggi.getMonth() >= 7 ? oggi.getFullYear() : oggi.getFullYear() - 1;
  return `${inizio}-${inizio + 1}`;
};

/** Calcola l'età a partire dalla data di nascita (formato YYYY-MM-DD) */
const calcolaEta = (dataNascita) => {
  if (!dataNascita) return null;
  const oggi = new Date();
  const nascita = new Date(dataNascita);
  let eta = oggi.getFullYear() - nascita.getFullYear();
  const mese = oggi.getMonth() - nascita.getMonth();
  if (mese < 0 || (mese === 0 && oggi.getDate() < nascita.getDate())) {
    eta--;
  }
  return eta;
};

const AppLogo = ({ style }) => (
  <Image
    source={require('../../assets/logo.png')}
    style={[style]}
    resizeMode="contain"
  />
);

const getCategorieVisibili = (ruolo, lang) => {
  const visibili: any[] = [];
  visibili.push({
    key: CATEGORIE_NOTIFICHE.ESITO_PRENOTAZIONE,
    label: ETICHETTE_CATEGORIE[lang]?.[CATEGORIE_NOTIFICHE.ESITO_PRENOTAZIONE] || 'Esito prenotazione'
  });
  if (puoApprovarePrenotazioni(ruolo)) {
    visibili.push({
      key: CATEGORIE_NOTIFICHE.NUOVA_PRENOTAZIONE,
      label: ETICHETTE_CATEGORIE[lang]?.[CATEGORIE_NOTIFICHE.NUOVA_PRENOTAZIONE] || 'Nuova richiesta prenotazione'
    });
  }
  if (puoGestireManutenzione(ruolo) || RUOLI_TIPO_SEGRETERIA.includes(ruolo)) {
    visibili.push({
      key: CATEGORIE_NOTIFICHE.NUOVA_SEGNALAZIONE,
      label: ETICHETTE_CATEGORIE[lang]?.[CATEGORIE_NOTIFICHE.NUOVA_SEGNALAZIONE] || 'Nuova segnalazione guasto'
    });
    visibili.push({
      key: CATEGORIE_NOTIFICHE.INIZIO_LAVORO,
      label: ETICHETTE_CATEGORIE[lang]?.[CATEGORIE_NOTIFICHE.INIZIO_LAVORO] || 'Inizio lavoro (presa in carico)'
    });
    visibili.push({
      key: CATEGORIE_NOTIFICHE.FINE_LAVORO,
      label: ETICHETTE_CATEGORIE[lang]?.[CATEGORIE_NOTIFICHE.FINE_LAVORO] || 'Fine lavoro (segnalazione risolta)'
    });
  }
  if (puoGestireAulaStudio(ruolo)) {
    visibili.push({
      key: CATEGORIE_NOTIFICHE.RICHIESTA_TURNO_AULA_STUDIO,
      label: ETICHETTE_CATEGORIE[lang]?.[CATEGORIE_NOTIFICHE.RICHIESTA_TURNO_AULA_STUDIO] || 'Nuova richiesta di turno Aula Studio'
    });
  }
  if (puoConfermareInsegnanti(ruolo)) {
    visibili.push({
      key: CATEGORIE_NOTIFICHE.RICHIESTA_INSEGNANTE,
      label: ETICHETTE_CATEGORIE[lang]?.[CATEGORIE_NOTIFICHE.RICHIESTA_INSEGNANTE] || 'Nuova richiesta di conferma insegnante'
    });
  }
  if (ruolo === 'insegnante') {
    visibili.push({
      key: CATEGORIE_NOTIFICHE.ESITO_TURNO_AULA_STUDIO,
      label: ETICHETTE_CATEGORIE[lang]?.[CATEGORIE_NOTIFICHE.ESITO_TURNO_AULA_STUDIO] || 'Esito richiesta di turno Aula Studio'
    });
  }
  return visibili;
};


export const TIPI_REGISTRO = {
  CREAZIONE_UTENTE: 'creazione_utente',
  MODIFICA_RUOLO_UTENTE: 'modifica_ruolo_utente',
  ELIMINAZIONE_UTENTE: 'eliminazione_utente',
  AGGIUNTA_AULA: 'aggiunta_aula',
  MODIFICA_AULA: 'modifica_aula',
  ELIMINAZIONE_AULA: 'eliminazione_aula',
  CREAZIONE_PRENOTAZIONE: 'creazione_prenotazione',
  APPROVAZIONE_PRENOTAZIONE: 'approvazione_prenotazione',
  RIFIUTO_PRENOTAZIONE: 'rifiuto_prenotazione',
  AGGIUNTA_DOMINIO: 'aggiunta_dominio',
  RIMOZIONE_DOMINIO: 'rimozione_dominio',
  AGGIUNTA_CLASSE: 'aggiunta_classe',
  MODIFICA_CLASSE: 'modifica_classe',
  ELIMINAZIONE_CLASSE: 'eliminazione_classe',
  CREAZIONE_SEGNALAZIONE: 'creazione_segnalazione',
  PRESA_IN_CARICO_SEGNALAZIONE: 'presa_in_carico_segnalazione',
  RISOLUZIONE_SEGNALAZIONE: 'risoluzione_segnalazione',
  CARICAMENTO_MANUALE: 'caricamento_manuale'
};

/** Se l'email è stata verificata dopo l'ultimo accesso, rinnova il token letto dalle regole del database. */
const aggiornaTokenVerifica = async (utente: any) => {
  if (!utente?.emailVerified) return;
  try {
    const { claims } = await utente.getIdTokenResult();
    if (!claims.email_verified) await utente.getIdToken(true);
  } catch (e) {
    console.warn('Token non rinnovato:', e);
  }
};

export default function App() {
  const [lang, setLang] = useState('it');
  // La lingua scelta resta salvata sul dispositivo (anche dalla schermata di accesso, prima di entrare).
  const linguaCaricataRef = useRef(false);
  useEffect(() => {
    AsyncStorage.getItem('linguaApp')
      .then((salvata) => {
        if (salvata === 'it' || salvata === 'ar') setLang(salvata);
      })
      .catch(() => {})
      .finally(() => {
        linguaCaricataRef.current = true;
      });
  }, []);
  useEffect(() => {
    if (!linguaCaricataRef.current) return;
    AsyncStorage.setItem('linguaApp', lang).catch(() => {});
  }, [lang]);
  const [isDarkMode, setIsDarkMode] = useState(true);
  // Il tema scelto resta ricordato sul dispositivo, come la lingua.
  useEffect(() => {
    AsyncStorage.getItem('temaApp').then((tema) => { if (tema === 'chiaro') setIsDarkMode(false); }).catch(() => {});
  }, []);
  const cambiaTema = () => {
    AsyncStorage.setItem('temaApp', isDarkMode ? 'chiaro' : 'scuro').catch(() => {});
    setIsDarkMode(!isDarkMode);
  };
  const [utentePermessiTarget, setUtentePermessiTarget] = useState<any>(null);
  const [permessiModifica, setPermessiModifica] = useState<Record<string, any>>({});
  const isRTL = lang === 'ar';

  const insets = useSafeAreaInsets();
  const { width: winWidth } = useWindowDimensions();
  // Telefono (app Android oppure sito su schermo stretto): menu in basso e testata compatta.
  const schermoStretto = Platform.OS === 'android' || winWidth < 700;
  const sitoSuTelefono = Platform.OS === 'web' && schermoStretto;
  const watermarkSize = Math.min(560, Math.max(220, winWidth * 0.68));
  const watermarkOffset = -(watermarkSize * (160 / 560));
  // Offset verticale ridotto rispetto a quello orizzontale: alza il logo così se ne vede di più
  const watermarkOffsetY = -(watermarkSize * (80 / 560));

  // ---- STATI AUTENTICAZIONE ----
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [mostraPassword, setMostraPassword] = useState(false);
  const [showManualiChoice, setShowManualiChoice] = useState(false);
  const [manualeInCaricamento, setManualeInCaricamento] = useState(null); // 'it' | 'ar' | null, mostra un piccolo indicatore mentre si recupera il file da Firestore

  // ---- STATI IMPOSTAZIONI → MANUALI (caricamento manuale IT/AR da parte del gestore) ----
  // manualiMeta[lingua]: undefined = non ancora controllato, false = nessun file caricato, oggetto = documento Firestore (contiene "updatedAt", "fileName", ...)
  const [manualiMeta, setManualiMeta] = useState<Record<string, any>>({});
  const [manualiStato, setManualiStato] = useState<Record<string, string>>({}); // 'uploading' | 'success' | 'error' per lingua
  const [nome, setNome] = useState('');
  const [isRegistering, setIsRegistering] = useState(false);
  const [loading, setLoading] = useState(false);

  const [user, setUser] = useState<any>(null);
  const [userRole, setUserRole] = useState('utente');
  const [userName, setUserName] = useState('');
  const [notifichePrefs, setNotifichePrefs] = useState<Record<string, any>>({});
  const [initializing, setInitializing] = useState(true);

  // ---- BIOMETRICO ----
  const [biometricoAttivo, setBiometricoAttivo] = useState(false);
  const [biometricoDisponibile, setBiometricoDisponibile] = useState(false);
  const [appBloccata, setAppBloccata] = useState(false);

  // ---- ALTRI STATI ----
  const [filtroMeseGestioneDropdownAperto, setFiltroMeseGestioneDropdownAperto] = useState(false);
  const [blockedMessage, setBlockedMessage] = useState('');
  const [emailNonVerificata, setEmailNonVerificata] = useState(false);

  // ---- NOTIFICHE ----
  const [notificheLista, setNotificheLista] = useState<any[]>([]);
  const [modalNotifiche, setModalNotifiche] = useState(false);

  // ---- STATI PRINCIPALI (AULE, PRENOTAZIONI, ECC.) ----
  const [sezioneSelezionata, setSezioneSelezionata] = useState<any>(null);
  const [vistaAttiva, setVistaAttiva] = useState('home');
  // Id di una richiesta di turno Aula Studio da aprire automaticamente (deep-link da una notifica).
  const [richiestaTurnoDaAprireId, setRichiestaTurnoDaAprireId] = useState<string | null>(null);

  const [aule, setAule] = useState<any[]>([]);
  // Fasce orarie delle aule generali: un'unica configurazione condivisa da tutte le sezioni
  // (Scuola Base, Media, Professionale, Comuni), modificabile da Impostazioni → Configurazione
  // guidata. Sostituisce la vecchia costante fissa FASCE_ORARIE.
  const { fasce: fasceOrarieAule } = useFasceOrarieAule(db, user?.uid);
  const FASCE_ORARIE = useMemo(() => fasceOrarieAuleComeStringhe(fasceOrarieAule), [fasceOrarieAule]);
  // Giorni minimi di anticipo richiesti per prenotare un'aula generale (Scuola Base, Media,
  // Professionale, Comuni), configurabile da Impostazioni → Configurazione guidata → Aule.
  // Sotto questo limite l'utente può comunque inviare una richiesta speciale (vedi
  // inviaPrenotazione), che finisce in Gestione Prenotazioni → ★ Speciali come le ricorrenti
  // oltre il limite normale, con lo stesso identico iter di approvazione.
  const { regole: regolePrenotazioneAule } = useRegolePrenotazioneAule(db, user?.uid);
  // Lingua e verso della pagina per i lettori di schermo (solo sito).
  useEffect(() => {
    if (Platform.OS === 'web' && typeof document !== 'undefined') document.documentElement.lang = lang;
  }, [lang]);
  const [erroreDati, setErroreDati] = useState(false); // true se il database non sta inviando aggiornamenti
  const [invioPrenotazione, setInvioPrenotazione] = useState(false); // true mentre si salva
  const invioInCorso = useRef(false); // blocca subito il doppio tocco: lo stato si aggiorna solo al disegno successivo
  const [prenotazioni, setPrenotazioni] = useState<any[]>([]);
  const [dominiLista, setDominiLista] = useState<any[]>([]);
  const [classiLista, setClassiLista] = useState<any[]>([]);
  const [utentiLista, setUtentiLista] = useState<any[]>([]);
  const [sezioniLista, setSezioniLista] = useState<any[]>([]);
  // Aula Studio: stato attivo/sospeso delle prenotazioni (Medie e IPI), lo stesso interruttore di Impostazioni → Aula Studio.
  const { prenotazioniAttive: aulaStudioPrenotazioniAttive } = useAulaStudioPrenotazioniAttive(db, user?.uid);

  // ---- SEZIONI FISSE E CLASSI-COME-AULE ----
  // La sezione scelta è la Scuola Professionale? (si riconosce dalla chiave interna, non dal nome:
  // si può rinominare la sezione senza rompere il modulo di prenotazione.)
  const isSezioneProfessionale = chiaveDaNomeSezione(sezioneSelezionata, sezioniLista) === 'professionale';
  // Le classi di Impostazioni → Classi sono le aule della voce fissa "Classi": IPI → Scuola Professionale,
  // Medie → Scuola Base. Nessun doppio elenco: sono calcolate dalle classi, non salvate tra le aule.
  const auleClassi = useMemo(() => {
    const nomeSezionePer = (chiave: string) => {
      const sez = sezioniLista.find((x) => chiaveSezione(x) === chiave);
      return sez ? sez.nome : null;
    };
    const nomeBase = nomeSezionePer('base');
    const nomeProf = nomeSezionePer('professionale');
    return classiLista
      .filter((c) => (c.tipo === 'ipi' && nomeProf) || (c.tipo === 'medie' && nomeBase))
      .map((c) => ({
        id: `classe_${c.id}`,
        classeId: c.id,
        nome: c.nome,
        capienza: c.capienza ? String(c.capienza) : '',
        sezione: c.tipo === 'ipi' ? nomeProf : nomeBase,
        ordine: c.ordine ?? 0,
        daClasse: true,
        sospesa: c.sospesa === true,
        anno: c.tipo === 'ipi' ? annoClasse(c) : null,
        // Nome arabo: solo per le classi di Scuola Base (es. "1 Elem. A" → "١ ابتدائى أ"); le IPI restano in italiano.
        nomeAr: c.tipo === 'medie' ? traduciNomeClasseAr(c.nome) : '',
      }));
  }, [classiLista, sezioniLista]);
  const auleTutte = useMemo(() => [...aule, ...auleClassi], [aule, auleClassi]);
  // ---- SOSPENSIONE DELLE PRENOTAZIONI ----
  // Ogni sezione, aula e classe ha un interruttore "Sospendi" in Impostazioni. Una sezione sospesa sospende
  // tutte le sue aule e classi. Il campo `sospesa` è salvato nel documento (sezioni / aule / classi).
  const sezioneSospesa = (nomeSezione?: string) => sezioniLista.some((x) => x.nome === nomeSezione && x.sospesa === true);
  const isAulaSospesa = (a: any) => !!a && (a.sospesa === true || sezioneSospesa(a.sezione));
  // Dentro Scuola Base / Scuola Professionale: la voce "Classi" è una scheda che apre la pagina con tutte le classi.
  const [classiAperte, setClassiAperte] = useState(false);
  useEffect(() => { setClassiAperte(false); }, [sezioneSelezionata, vistaAttiva]);

  // ---- STATI PER MODALITÀ MODIFICA E GESTIONE ----
  const [nuovaSezioneNome, setNuovaSezioneNome] = useState('');
  const [nuovaSezioneNomeAr, setNuovaSezioneNomeAr] = useState('');
  const [modalNuovaSezione, setModalNuovaSezione] = useState(false);
  const [modalitaModificaClassi, setModalitaModificaClassi] = useState(false);
  const [mostraFormAggiungiClasse, setMostraFormAggiungiClasse] = useState(false);

  const [sezioneInModifica, setSezioneInModifica] = useState<any>(null);
  const [nomeSezioneInModifica, setNomeSezioneInModifica] = useState('');
  const [nomeSezioneInModificaAr, setNomeSezioneInModificaAr] = useState('');
  const [modalModificaSezione, setModalModificaSezione] = useState(false);

  // ---- FILTRI ----
  const [filtroUtente, setFiltroUtente] = useState('');
  const [filtroAula, setFiltroAula] = useState('');
  const [filtroData, setFiltroData] = useState('');
  const [cercaUtenteQuery, setCercaUtenteQuery] = useState('');

  // ---- RESET ----
  const [resetTipoSelezionato, setResetTipoSelezionato] = useState('prenotazioni');
  const [esportazioneInCorso, setEsportazioneInCorso] = useState(false);
  const [resetModalita, setResetModalita] = useState('mensile');
  const [resetMeseSelezionato, setResetMeseSelezionato] = useState(dataLocale().slice(0, 7));
  const [resetAnnoSelezionato, setResetAnnoSelezionato] = useState(String(new Date().getFullYear()));
  const [resetMeseDropdownAperto, setResetMeseDropdownAperto] = useState(false);

  // ---- BLOCCA UTENTI ----
  const [bloccaModalita, setBloccaModalita] = useState('mensile');
  const [bloccaMeseSelezionato, setBloccaMeseSelezionato] = useState(dataLocale().slice(0, 7));
  const [bloccaAnnoSelezionato, setBloccaAnnoSelezionato] = useState(String(new Date().getFullYear()));
  const [bloccaMeseDropdownAperto, setBloccaMeseDropdownAperto] = useState(false);
  const [bloccaCercaQuery, setBloccaCercaQuery] = useState('');

  // ---- ARCHIVIO MANUTENZIONE ----
  const [archivioManutenzioneModalita, setArchivioManutenzioneModalita] = useState('mensile');
  const [archivioManutenzioneMeseSelezionato, setArchivioManutenzioneMeseSelezionato] = useState(dataLocale().slice(0, 7));
  const [archivioManutenzioneAnnoSelezionato, setArchivioManutenzioneAnnoSelezionato] = useState(String(new Date().getFullYear()));
  const [archivioManutenzioneMeseDropdownAperto, setArchivioManutenzioneMeseDropdownAperto] = useState(false);
  // Reset segnalazioni: di base elimina solo le "Risolto"; spuntando questa casella elimina anche quelle ancora aperte (es. di aule cancellate).
  const [archivioManutenzioneIncludiNonRisolte, setArchivioManutenzioneIncludiNonRisolte] = useState(false);

  // ---- CALENDARIO ----
  const [calendarioMeseSelezionato, setCalendarioMeseSelezionato] = useState<any>(null);
  const [giornoCalendarioSelezionato, setGiornoCalendarioSelezionato] = useState<any>(null);

  // ---- GESTIONE PRENOTAZIONI ----
  const [gestioneMeseSelezionato, setGestioneMeseSelezionato] = useState<any>(null);
  const [giornoGestioneSelezionato, setGiornoGestioneSelezionato] = useState<any>(null);
  const [gestioneVistaSpeciali, setGestioneVistaSpeciali] = useState(false);
  const [prenotazioneDettaglio, setPrenotazioneDettaglio] = useState<any>(null);

  // ---- MANUTENZIONE ----
  const [manutenzioneLista, setManutenzioneLista] = useState<any[]>([]);
  const [modalNuovaSegnalazione, setModalNuovaSegnalazione] = useState(false);
  const [aulaManutenzioneSelezionata, setAulaManutenzioneSelezionata] = useState<any>(null);
  const [aulaManutenzioneDropdownAperto, setAulaManutenzioneDropdownAperto] = useState(false);
  const [tipoGuastoSelezionato, setTipoGuastoSelezionato] = useState<any>(null);
  const [descrizioneGuasto, setDescrizioneGuasto] = useState('');
  const [filtroStatoManutenzione, setFiltroStatoManutenzione] = useState('Tutte');
  const [filtroStatoManutenzioneDropdownAperto, setFiltroStatoManutenzioneDropdownAperto] = useState(false);
  const [segnalazioneDettaglio, setSegnalazioneDettaglio] = useState<any>(null);
  const [nuovaVoceDiario, setNuovaVoceDiario] = useState('');

  // ---- UTENTI (RUOLO, DETTAGLIO) ----
  const [utenteRuoloModalTarget, setUtenteRuoloModalTarget] = useState<any>(null);
  const [utenteDettaglioTarget, setUtenteDettaglioTarget] = useState<any>(null);
  const [filtroMeseCalendarioDropdownAperto, setFiltroMeseCalendarioDropdownAperto] = useState(false);

  // ---- PRENOTAZIONE MODALE ----
  const [aulaInPrenotazione, setAulaInPrenotazione] = useState<any>(null);
  const [dataPrenotazioneObj, setDataPrenotazioneObj] = useState(new Date());
  const [dataPrenotazione, setDataPrenotazione] = useState(dataLocale());
  const [showDatePicker, setShowDatePicker] = useState(false);
  const [ripeti, setRipeti] = useState(false);
  const [dataFineRipetizione, setDataFineRipetizione] = useState('');
  const [dataFineRipetizioneObj, setDataFineRipetizioneObj] = useState(new Date());
  const [showDatePickerFine, setShowDatePickerFine] = useState(false);
  const [fasceSelezionate, setFasceSelezionate] = useState<any[]>([]);
  const [motivo, setMotivo] = useState('');
  const [classe, setClasse] = useState('');
  const [insegnanteRiferimento, setInsegnanteRiferimento] = useState('');
  const [studenteIPI, setStudenteIPI] = useState<any>(null);
  const [partecipanti, setPartecipanti] = useState(['']);

  // ---- AULA MODALE ----
  const [modalNuovaAula, setModalNuovaAula] = useState(false);
  const [aulaInModifica, setAulaInModifica] = useState<any>(null);
  const [nomeNuovaAula, setNomeNuovaAula] = useState('');
  const [nomeNuovaAulaAr, setNomeNuovaAulaAr] = useState('');
  const [capienzaNuovaAula, setCapienzaNuovaAula] = useState('');
  const [passaATevtNuovaAula, setPassaATevtNuovaAula] = useState(false);

  // ---- BLOCCO AULA ----
  const [modalBloccoAula, setModalBloccoAula] = useState(false);
  const [aulaDaBloccare, setAulaDaBloccare] = useState<any>(null);
  const [dataInizioBlocco, setDataInizioBlocco] = useState('');
  const [dataInizioBloccoObj, setDataInizioBloccoObj] = useState(new Date());
  const [showDatePickerBloccoInizio, setShowDatePickerBloccoInizio] = useState(false);
  const [dataFineBlocco, setDataFineBlocco] = useState('');
  const [dataFineBloccoObj, setDataFineBloccoObj] = useState(new Date());
  const [showDatePickerBloccoFine, setShowDatePickerBloccoFine] = useState(false);
  const [motivoBlocco, setMotivoBlocco] = useState('');

  // ---- IMPOSTAZIONI ----
  const [impostazioniVista, setImpostazioniVista] = useState('menu');
  // Menu Impostazioni: accordion a gruppo singolo — null = tutti i gruppi chiusi, altrimenti la key
  // del gruppo aperto (aprirne un altro chiude automaticamente quello precedente).
  const [gruppoImpostazioniAperto, setGruppoImpostazioniAperto] = useState<string | null>(null);
  const apriGruppoImpostazioni = (chiave: string) => setGruppoImpostazioniAperto((corrente) => (corrente === chiave ? null : chiave));
  const [esportaTipoSelezionato, setEsportaTipoSelezionato] = useState('prenotazioni');
  const [righeEspanseBloccoUtenti, setRigheEspanseBloccoUtenti] = useState<Record<string, any>>({}); // solo Android: id utente -> true se la riga della tabella "Blocca" è aperta
  const [righeEspansePermessiAvanzati, setRigheEspansePermessiAvanzati] = useState<Record<string, any>>({}); // solo Android: id utente -> true se la riga della tabella "Impostazioni Avanzate" è aperta

  // ---- AGGIUNGI UTENTE ----
  const [modalAggiungiUtente, setModalAggiungiUtente] = useState(false);
  const [nuovoUtenteNome, setNuovoUtenteNome] = useState('');
  const [nuovoUtenteEmail, setNuovoUtenteEmail] = useState('');
  const [nuovoUtentePassword, setNuovoUtentePassword] = useState('');
  const [nuovoUtenteRuolo, setNuovoUtenteRuolo] = useState('utente');
  const [modalScegliRuoloNuovoUtente, setModalScegliRuoloNuovoUtente] = useState(false);
  const [nuovoRuoloPersonalizzatoAttivo, setNuovoRuoloPersonalizzatoAttivo] = useState(false);
  const [nuovoDominio, setNuovoDominio] = useState('');
  const [nuovaClasseNome, setNuovaClasseNome] = useState('');
  const [classeInModifica, setClasseInModifica] = useState<any>(null);
  const [nuovaClasseTipo, setNuovaClasseTipo] = useState('medie');
  const [nuovaClasseCapienza, setNuovaClasseCapienza] = useState('');
  const [nuovaClasseAnno, setNuovaClasseAnno] = useState(''); // '' = automatico dal nome (solo IPI)

  // ---- NUOVI STATI PER PROFILI E SCADENZA ----
  const [profiloDaCompletare, setProfiloDaCompletare] = useState(false); // true se l'utente deve completare il profilo
  const [necessitaDatiAulaStudio, setNecessitaDatiAulaStudio] = useState(false); // true se uno studente già registrato deve ancora completare tipo scuola/classe/numero registro
  const [modalProfiloPersonale, setModalProfiloPersonale] = useState(false); // modale profilo personale
  const [utenteProfiloModifica, setUtenteProfiloModifica] = useState<any>(null); // utente selezionato per modifica profilo (da sezione Profili)
  const [profiloModificaDati, setProfiloModificaDati] = useState<Record<string, any>>({}); // dati del form di modifica profilo (nome, anno, classe, dataNascita, dataScadenza); il Ruolo si legge da utenteProfiloModifica.role
  const [modalScegliClasseProfilo, setModalScegliClasseProfilo] = useState(false);
  const [modalScegliRuoloProfilo, setModalScegliRuoloProfilo] = useState(false);
  const [filtroRuoloProfiliDropdownAperto, setFiltroRuoloProfiliDropdownAperto] = useState(false);
  const [showDatePickerProfiloNascita, setShowDatePickerProfiloNascita] = useState(false); // solo Android: calendario data di nascita nella modifica profilo
  const [showDatePickerProfiloScadenza, setShowDatePickerProfiloScadenza] = useState(false); // solo Android: calendario data di scadenza nella modifica profilo
  const [filtriProfili, setFiltriProfili] = useState({
    ricerca: '',
    ruolo: 'tutti',
    classe: 'tutte',
    annoScolastico: 'tutti'
  });

  // ---- STATI PER SCHERMATA COMPLETA PROFILO ----
  const [tipoUtenteScelto, setTipoUtenteScelto] = useState<any>(null); // 'studente' | 'insegnante'
  const [annoScolasticoScelto, setAnnoScolasticoScelto] = useState('');
  const [classeScelta, setClasseScelta] = useState('');
  const [modalScegliClasseRegistrazione, setModalScegliClasseRegistrazione] = useState(false);
  const [dataNascitaScelta, setDataNascitaScelta] = useState('');
  const [dataNascitaObj, setDataNascitaObj] = useState(new Date());
  const [showDatePickerNascita, setShowDatePickerNascita] = useState(false);
  // MODIFICATO: dati Aula Studio chiesti allo studente nello stesso step di completamento profilo
  // (o, per chi è già registrato, nel mini-form una tantum al prossimo accesso).
  const [aulaStudioTipoScuolaScelto, setAulaStudioTipoScuolaScelto] = useState<any>(null); // 'medie' | 'ipi'
  const [aulaStudioNumeroRegistroScelto, setAulaStudioNumeroRegistroScelto] = useState('');
  const [salvandoDatiAulaStudio, setSalvandoDatiAulaStudio] = useState(false);

  // Calendario data di nascita (completamento profilo, app Android/iOS).
  // CORRETTO: prima questa funzione era vuota e la data scelta andava persa.
  const onChangeDateNascita = (event: any, selectedDate?: Date) => {
    if (Platform.OS !== 'ios') setShowDatePickerNascita(false);
    if (event?.type === 'dismissed' || !selectedDate) return;
    setDataNascitaObj(selectedDate);
    // Data locale (non toISOString, che in Egitto può spostare la data al giorno prima).
    const aa = selectedDate.getFullYear();
    const mm = String(selectedDate.getMonth() + 1).padStart(2, '0');
    const gg = String(selectedDate.getDate()).padStart(2, '0');
    setDataNascitaScelta(`${aa}-${mm}-${gg}`);
  };

  // ---- STATI PER AGGIUNTA UTENTE CON PROFILO TEMPORANEO ----
  const [isTemporaneo, setIsTemporaneo] = useState(false);
  const [dataScadenzaUtente, setDataScadenzaUtente] = useState('');
  const [showDatePickerScadenza, setShowDatePickerScadenza] = useState(false);

  // ---- REGISTRO ATTIVITÀ ----
  const [registroAttivita, setRegistroAttivita] = useState<any[]>([]);
  const [registroDettaglio, setRegistroDettaglio] = useState<any>(null); // solo Android: riga registro attività selezionata
  const [filtroTipoRegistro, setFiltroTipoRegistro] = useState('Tutte');
  const [filtroModalitaRegistro, setFiltroModalitaRegistro] = useState('mensile');
  const [filtroMeseRegistro, setFiltroMeseRegistro] = useState(dataLocale().slice(0, 7));
  const [filtroAnnoRegistro, setFiltroAnnoRegistro] = useState(String(new Date().getFullYear()));
  const [filtroTipoRegistroDropdownAperto, setFiltroTipoRegistroDropdownAperto] = useState(false);
  const [filtroMeseRegistroDropdownAperto, setFiltroMeseRegistroDropdownAperto] = useState(false);

  // ---- DERIVATI ----
  const colors = getThemeColors(isDarkMode);
  const styles = getDynamicStyles(colors, isRTL);

  // Funzioni helper per risolvere nomi sezioni/aule in arabo
  const risolviNomeSezione = (nome, currentLangArg) => {
    if (currentLangArg === 'ar') {
      const sez = sezioniLista.find((s) => s.nome === nome);
      if (sez && sez.nomeAr && sez.nomeAr.trim()) return sez.nomeAr.trim();
    }
    return etichettaSezione(nome, currentLangArg);
  };

  const risolviNomeAula = (nome, currentLangArg) => {
    if (currentLangArg === 'ar') {
      const aulaTrovata = aule.find((a) => a.nome === nome);
      if (aulaTrovata && aulaTrovata.nomeAr && aulaTrovata.nomeAr.trim()) return aulaTrovata.nomeAr.trim();
      // Classi di Scuola Base: nome tradotto. Se una classe IPI ha lo stesso nome, resta in italiano.
      const classiStessoNome = auleClassi.filter((a) => a.nome === nome);
      if (classiStessoNome.length > 0 && classiStessoNome.every((a) => a.nomeAr)) return classiStessoNome[0].nomeAr;
    }
    return nome;
  };

  // Nome di una classe per la visualizzazione (elenchi e selettori): arabo solo per le classi di Scuola Base.
  const nomeClasseVisibile = (nome: string, currentLangArg = lang) => {
    if (currentLangArg !== 'ar') return nome;
    const stesse = classiLista.filter((c) => c.nome === nome);
    if (stesse.length > 0 && stesse.every((c) => c.tipo === 'medie')) return traduciNomeClasseAr(nome);
    return nome;
  };

  // Stile per input date su web
  const webDateInputStyle: any = {
    backgroundColor: colors.surface,
    color: colors.textMain,
    padding: 12,
    borderRadius: 8,
    border: `1px solid ${colors.border}`,
    marginBottom: 12,
    fontSize: 15,
    width: '100%',
    boxSizing: 'border-box'
  };

  // Verifica dominio consentito per la registrazione
  const verifyDomain = async (userEmail) => {
    try {
      const snap = await getDocs(collection(db, 'allowed_domains'));
      if (!snap.empty) {
        const allowedDomains = snap.docs.map(d => d.data().domain.toLowerCase());
        const userDomain = userEmail.split('@')[1]?.toLowerCase();
        if (allowedDomains.length > 0 && !allowedDomains.includes(userDomain)) return false;
      }
      return true;
    } catch (e) {
      return true;
    }
  };

  // ---- REGISTRO ATTIVITÀ ----
  const registraAttivita = async (tipo, dettaglio) => {
    if (!user) return;
    try {
      await addDoc(collection(db, 'registro_attivita'), {
        userId: user.uid,
        userEmail: user.email,
        userName: userName,
        tipo: tipo,
        dettaglio: dettaglio,
        timestamp: new Date().toISOString()
      });
    } catch (e) {
      console.warn('Errore registrazione attività:', e);
    }
  };

  // Carica il registro attività (usato nelle impostazioni)
  const caricaRegistroAttivita = async () => {
    try {
      const snap = await getDocs(query(collection(db, 'registro_attivita'), orderBy('timestamp', 'desc'), limit(2000)));
      const lista = snap.docs.map(d => ({ id: d.id, ...(d.data() as any) }));
      lista.sort((a, b) => (b.timestamp || '').localeCompare(a.timestamp || ''));
      setRegistroAttivita(lista);
    } catch (e) {
      console.warn('Errore caricamento registro attività:', e);
    }
  };

  // ---- GESTIONE AUTH (LOGIN / REGISTRAZIONE) ----
  const handleAuth = async () => {
    if (!email || !password || (isRegistering && !nome)) {
      mostraAlert(t('attenzione', lang), t('compilaTuttiICampi', lang));
      return;
    }
    setLoading(true);
    setBlockedMessage('');

    const cleanEmail = email.trim().toLowerCase();
    const cleanPassword = password.trim();

    // Controllo dominio solo in registrazione
    if (isRegistering) {
      const isAllowed = await verifyDomain(cleanEmail);
      if (!isAllowed) {
        setLoading(false);
        setBlockedMessage(t('nonHaiAccesso', lang));
        return;
      }
    }

    try {
      let firebaseUser;
      let bypassVerificaEmail = false;

      if (isRegistering) {
        // ---- REGISTRAZIONE NUOVO UTENTE ----
        const res = await createUserWithEmailAndPassword(auth, cleanEmail, cleanPassword);
        firebaseUser = res.user;
        await sendEmailVerification(firebaseUser);

        // Creazione documento utente con i NUOVI CAMPI
        await setDoc(doc(db, 'users', firebaseUser.uid), {
          nome: nome.trim(),
          email: cleanEmail,
          role: 'utente',
          emailVerified: false,
          createdAt: new Date().toISOString(),
          notifichePrefs: {
            [CATEGORIE_NOTIFICHE.NUOVA_PRENOTAZIONE]: true,
            [CATEGORIE_NOTIFICHE.ESITO_PRENOTAZIONE]: true,
            [CATEGORIE_NOTIFICHE.NUOVA_SEGNALAZIONE]: true,
            [CATEGORIE_NOTIFICHE.INIZIO_LAVORO]: true,
            [CATEGORIE_NOTIFICHE.FINE_LAVORO]: true
          },
          // NUOVI CAMPI PROFILO
          annoScolastico: null,
          dataNascita: null,
          classe: null,
          profiloCompleto: false,
          rolePersonalizzato: null,
          dataScadenza: null
        });

        setUserName(nome.trim());
        setUserRole('utente');
        // Il listener onAuthStateChanged legge users/{uid} prima che setDoc sia
        // completato, quindi non può impostare questo flag: lo facciamo qui, così
        // dopo la verifica email compare subito la schermata "Completa profilo".
        setProfiloDaCompletare(true);

      } else {
        // ---- LOGIN ----
        const res = await signInWithEmailAndPassword(auth, cleanEmail, cleanPassword);
        firebaseUser = res.user;
        const userDoc = await getDoc(doc(db, 'users', firebaseUser.uid));

        if (userDoc.exists()) {
          const datiUtente = userDoc.data();

          // 1. Controllo bloccato
          if (datiUtente.bloccato === true) {
            await signOut(auth);
            setLoading(false);
            setBlockedMessage(t('accountBloccatoMessaggio', lang));
            return;
          }

          // 2. Controllo scadenza profilo temporaneo
          if (datiUtente.dataScadenza && String(datiUtente.dataScadenza).slice(0, 10) < dataLocale()) {
            await updateDoc(doc(db, 'users', firebaseUser.uid), { bloccato: true });
            await signOut(auth);
            setLoading(false);
            setBlockedMessage(`${t('profiloScaduto', lang)} ${formattaDataOra(datiUtente.dataScadenza, lang)}.`);
            return;
          }

          // 3. Impostazione ruolo e nome
          setUserRole(datiUtente.role || 'utente');
          setUserName(datiUtente.nome || cleanEmail);

          // 4. Migrazione preferenze notifiche (se non esistono)
          let prefs = datiUtente.notifichePrefs || {};
          if (!datiUtente.notifichePrefs) {
            const oldPrenotazioni = datiUtente.notifichePrenotazioni !== undefined ? datiUtente.notifichePrenotazioni : true;
            const oldSegnalazioni = datiUtente.notificheSegnalazioni !== undefined ? datiUtente.notificheSegnalazioni : true;
            prefs = {
              [CATEGORIE_NOTIFICHE.NUOVA_PRENOTAZIONE]: oldPrenotazioni,
              [CATEGORIE_NOTIFICHE.ESITO_PRENOTAZIONE]: oldPrenotazioni,
              [CATEGORIE_NOTIFICHE.NUOVA_SEGNALAZIONE]: oldSegnalazioni,
              [CATEGORIE_NOTIFICHE.INIZIO_LAVORO]: oldSegnalazioni,
              [CATEGORIE_NOTIFICHE.FINE_LAVORO]: oldSegnalazioni
            };
            try {
              await updateDoc(doc(db, 'users', firebaseUser.uid), { notifichePrefs: prefs });
            } catch (e) {}
          }
          setNotifichePrefs(prefs);

          // 5. Verifica email bypass per utenti creati da gestore
          bypassVerificaEmail = datiUtente.creatoDaGestore === true;
          if (bypassVerificaEmail && datiUtente.primoAccessoEffettuato === false) {
            try { await updateDoc(doc(db, 'users', firebaseUser.uid), { primoAccessoEffettuato: true }); } catch (e) {}
          }

          // 6. Controllo se profilo completo
          if (deveCompletareProfilo(datiUtente)) {
            setProfiloDaCompletare(true);
          } else {
            setProfiloDaCompletare(false);
          }
          // MODIFICATO: studenti già registrati prima dell'introduzione di
          // Aula Studio non hanno ancora tipo scuola/classe/numero di
          // registro: li completano una tantum al prossimo accesso.
          setNecessitaDatiAulaStudio(datiUtente.role === 'studente' && !datiUtente.aulaStudioProfiloCompletato);
          // MODIFICATO: le classi (con il campo "tipo" Medie/IPI) servono già
          // durante la schermata di completamento profilo, che va in scena
          // PRIMA del caricamento dei dati: le carichiamo qui a parte.
          try {
            const snapClassiPrecoce = await getDocs(collection(db, 'classi'));
            setClassiLista(snapClassiPrecoce.docs.map(d => ({ id: d.id, ...(d.data() as any) })).sort((a, b) => (a.ordine ?? 0) - (b.ordine ?? 0)));
          } catch (e) {}
        }
      }

      setUser(firebaseUser);

      // Verifica email
      if (!firebaseUser.emailVerified && !bypassVerificaEmail) {
        setEmailNonVerificata(true);
      } else {
        setEmailNonVerificata(false);
        if (!bypassVerificaEmail) {
          try { await updateDoc(doc(db, 'users', firebaseUser.uid), { emailVerified: true }); } catch (e) {}
        }
      }

    } catch (err) {
      console.warn('Accesso non riuscito:', err.code);
      const ar = lang === 'ar';
      const spiegazioni = {
        'auth/invalid-email': ar ? 'البريد الإلكتروني غير صحيح.' : "L'indirizzo email non è scritto correttamente.",
        'auth/weak-password': ar ? 'كلمة المرور قصيرة جدًا: 6 أحرف على الأقل.' : 'La password è troppo corta: servono almeno 6 caratteri.',
        'auth/missing-password': ar ? 'اكتب كلمة المرور.' : 'Scrivi la password.',
        'auth/too-many-requests': ar ? 'محاولات كثيرة. انتظر بضع دقائق ثم حاول مرة أخرى.' : 'Troppi tentativi. Aspetta qualche minuto e riprova.',
        'auth/network-request-failed': ar ? 'لا يوجد اتصال بالإنترنت.' : 'Connessione assente. Controlla internet e riprova.',
        'auth/user-disabled': ar ? 'هذا الحساب معطل.' : 'Questo account è disattivato.',
      };
      if (['auth/invalid-credential', 'auth/user-not-found', 'auth/wrong-password'].includes(err.code)) {
        mostraAlert(t('erroreDiAccesso', lang), t('credenzialiNonValide', lang));
      } else if (err.code === 'auth/email-already-in-use') {
        mostraAlert(t('emailGiaRegistrata', lang), t('emailGiaRegistrataDettaglio', lang));
      } else {
        mostraAlert(t('errore', lang), spiegazioni[err.code] || (ar ? 'تعذر الدخول. حاول مرة أخرى.' : 'Accesso non riuscito. Riprova tra poco.'));
      }
    } finally {
      setLoading(false);
    }
  };

  // ---- REINVIA EMAIL VERIFICA ----
  const reinviaEmailVerifica = async () => {
    if (!auth.currentUser) {
      mostraAlert(t('errore', lang), t('nessunUtenteAutenticato', lang));
      return;
    }
    try {
      await sendEmailVerification(auth.currentUser);
      mostraAlert('', t('emailInviataDiNuovo', lang));
    } catch (e) {
      mostraAlert(t('errore', lang), e.code + ': ' + e.message);
    }
  };

  // ---- APRE IL MANUALE AMMINISTRATIVO (IT/AR) DALLA SCHERMATA DI ACCESSO ----
  // Prova prima il file caricato dal gestore su Firestore (Impostazioni →
  // Manuali, collezione "manuali", contenuto in base64); se non è mai stato
  // caricato nulla, usa la copia predefinita pubblicata insieme al sito.
  const apriManuale = async (linguaManuale) => {
    setManualeInCaricamento(linguaManuale);
    try {
      const snap = await getDoc(doc(db, 'manuali', linguaManuale));
      const dati = snap.exists() ? snap.data() : null;
      if (!dati || !dati.base64) throw new Error('manuale non caricato');
      const nomeFile = dati.fileName || `manuale-amministrativo-${linguaManuale}.pdf`;
      const mime = dati.contentType || 'application/pdf';
      if (Platform.OS === 'web') {
        const byteChars = atob(dati.base64);
        const byteNumbers = new Array(byteChars.length);
        for (let i = 0; i < byteChars.length; i++) byteNumbers[i] = byteChars.charCodeAt(i);
        const blob = new Blob([new Uint8Array(byteNumbers)], { type: mime });
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = nomeFile;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        URL.revokeObjectURL(url);
      } else {
        const uri = FileSystem.cacheDirectory + nomeFile;
        await FileSystem.writeAsStringAsync(uri, dati.base64, { encoding: FileSystem.EncodingType.Base64 });
        const disponibile = await Sharing.isAvailableAsync();
        if (disponibile) {
          await Sharing.shareAsync(uri, { mimeType: mime, dialogTitle: nomeFile });
        } else {
          await Linking.openURL(MANUALE_FALLBACK_URL[linguaManuale]);
        }
      }
    } catch (e) {
      await Linking.openURL(MANUALE_FALLBACK_URL[linguaManuale]);
    } finally {
      setManualeInCaricamento(null);
      setShowManualiChoice(false);
    }
  };

  // ---- IMPOSTAZIONI → MANUALI: carica/sostituisce il manuale IT o AR ----
  // MODIFICATO: salvato in Firestore (base64), non su Firebase Storage
  // (Storage richiede il piano a pagamento Blaze anche solo per l'attivazione
  // iniziale; Firestore resta gratuito). Limite ~700 KB (MANUALE_MAX_BYTES)
  // per restare sotto il tetto di 1 MiB per documento di Firestore.
  const caricaManuale = (linguaManuale) => {
    if (Platform.OS !== 'web') return;
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.pdf,application/pdf';
    input.onchange = async (ev: any) => {
      const file = ev.target.files && ev.target.files[0];
      if (!file) return;
      if (!/\.pdf$/i.test(file.name)) {
        mostraAlert(t('errore', lang), t('manualiFormatoNonValido', lang));
        return;
      }
      if (file.size > MANUALE_MAX_BYTES) {
        mostraAlert(t('errore', lang), t('manualiFileTroppoGrande', lang));
        return;
      }
      setManualiStato((s) => ({ ...s, [linguaManuale]: 'uploading' }));
      try {
        const base64 = await new Promise((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(String(reader.result).split(',')[1] || '');
          reader.onerror = reject;
          reader.readAsDataURL(file);
        });
        const datiManuale = {
          base64,
          fileName: file.name,
          contentType: file.type || 'application/pdf',
          size: file.size,
          updatedAt: new Date().toISOString(),
          updatedByEmail: user?.email || null,
        };
        await setDoc(doc(db, 'manuali', linguaManuale), datiManuale);
        setManualiMeta((m) => ({ ...m, [linguaManuale]: datiManuale }));
        setManualiStato((s) => ({ ...s, [linguaManuale]: 'success' }));
        registraAttivita(TIPI_REGISTRO.CARICAMENTO_MANUALE, `Manuale amministrativo (${linguaManuale.toUpperCase()}) aggiornato: ${file.name}`);
      } catch (e) {
        console.warn('Errore caricamento manuale:', e);
        setManualiStato((s) => ({ ...s, [linguaManuale]: 'error' }));
      }
    };
    input.click();
  };

  // ---- CONTROLLA SE EMAIL È STATA VERIFICATA ----
  const controllaEmailVerificata = async () => {
    try {
      if (auth.currentUser) {
        await auth.currentUser.reload();
        if (auth.currentUser.emailVerified) {
          // Il database controlla l'email nel token: va rinnovato, altrimenti resta "non verificata" per un'ora.
          await auth.currentUser.getIdToken(true);
          setEmailNonVerificata(false);
          await updateDoc(doc(db, 'users', auth.currentUser.uid), { emailVerified: true });
        } else {
          mostraAlert(t('attenzione', lang), t('emailNonVerificataAncora', lang));
        }
      }
    } catch (e) {
      mostraAlert(t('errore', lang), e.message);
    }
  };

  // ---- RESET PASSWORD ----
  const handlePasswordReset = async () => {
    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail) {
      mostraAlert(t('attenzione', lang), t('inserisciEmailPrimaReset', lang));
      return;
    }
    try {
      await sendPasswordResetEmail(auth, cleanEmail);
      mostraAlert('', t('emailResetInviata', lang));
    } catch (e) {
      if (e.code === 'auth/user-not-found') {
        mostraAlert(t('errore', lang), t('emailNonRegistrataReset', lang));
      } else {
        mostraAlert(t('errore', lang), e.message);
      }
    }
  };

  // ---- LOGOUT ----
  const handleLogout = async () => {
    setUser(null);
    setUtentiLista([]);
    setPrenotazioni([]);
    setManutenzioneLista([]);
    setNotificheLista([]);
    setErroreDati(false);
    setUserRole('utente');
    setEmailNonVerificata(false);
    setSezioneSelezionata(null);
    setVistaAttiva('home');
    setEmail('');
    setPassword('');
    setNome('');
    setAppBloccata(false);
    setProfiloDaCompletare(false);
    try {
      await signOut(auth);
    } catch (e) {
      console.error('Errore logout:', e);
    }
  };

  // ---- COMPLETAMENTO PROFILO (dopo verifica email) ----
  const completaProfilo = async () => {
    if (!tipoUtenteScelto) {
      mostraAlert(t('attenzione', lang), t('scegliTipo', lang));
      return;
    }
    if (!dataNascitaScelta) {
      mostraAlert(t('attenzione', lang), t('dataNascita', lang) + ' obbligatoria.');
      return;
    }
    if (tipoUtenteScelto === 'studente') {
      if (!annoScolasticoScelto) {
        mostraAlert(t('attenzione', lang), t('annoScolastico', lang) + ' obbligatorio.');
        return;
      }
      if (!classeScelta) {
        mostraAlert(t('attenzione', lang), t('classe', lang) + ' obbligatoria.');
        return;
      }
      // MODIFICATO: allo stesso passo chiediamo anche i dati per Aula Studio,
      // così lo studente non deve più fare una registrazione separata dopo.
      if (!aulaStudioTipoScuolaScelto) {
        mostraAlert(t('attenzione', lang), t('aulaStudioSceglieTipoScuola', lang));
        return;
      }
      if (!aulaStudioNumeroRegistroScelto.trim()) {
        mostraAlert(t('attenzione', lang), t('aulaStudioNumeroInClasse', lang) + ' obbligatorio.');
        return;
      }
    }
    if (salvandoDatiAulaStudio) return;
    // Chi dichiara di essere insegnante NON diventa insegnante da solo (un insegnante fa
    // l'appello e dà i pallini): resta "utente" con una richiesta in attesa, che la
    // Segreteria o il Direttore confermano da Impostazioni → Richieste insegnanti.
    if (tipoUtenteScelto === 'insegnante') {
      setSalvandoDatiAulaStudio(true);
      try {
        await updateDoc(doc(db, 'users', user.uid), {
          annoScolastico: null,
          classe: null,
          dataNascita: dataNascitaScelta,
          richiestaInsegnante: 'in attesa',
          richiestaInsegnanteIl: new Date().toISOString(),
          profiloCompleto: true
        });
        await avvisaChiConfermaInsegnanti();
        setProfiloDaCompletare(false);
        mostraAlert('', lang === 'ar'
          ? 'تم إرسال طلبك. ستقوم السكرتارية أو المدير بتأكيد أنك معلم، وبعدها ستظهر لك وظائف المعلمين.'
          : 'Richiesta inviata. La Segreteria o il Direttore confermeranno che sei un insegnante: dopo la conferma vedrai le funzioni degli insegnanti.');
      } catch (e) {
        mostraAlert(t('errore', lang), e.message);
      } finally {
        setSalvandoDatiAulaStudio(false);
      }
      return;
    }
    setSalvandoDatiAulaStudio(true);
    try {
      await updateDoc(doc(db, 'users', user.uid), {
        // Il Ruolo è l'unica fonte di verità. Da qui si può diventare solo 'studente'
        // (gli insegnanti passano dalla conferma, vedi sopra).
        role: tipoUtenteScelto,
        annoScolastico: tipoUtenteScelto === 'studente' ? annoScolasticoScelto : null,
        dataNascita: dataNascitaScelta,
        classe: tipoUtenteScelto === 'studente' ? classeScelta : null,
        richiestaInsegnante: null,
        profiloCompleto: true
      });
      if (tipoUtenteScelto === 'studente') {
        const { nome: nomeSep, cognome: cognomeSep } = separaNomeCognomeAulaStudio(userName);
        await salvaProfiloAulaStudio(db, user.uid, {
          tipoScuola: aulaStudioTipoScuolaScelto,
          classe: classeScelta,
          numeroRegistro: aulaStudioNumeroRegistroScelto.trim(),
          nomeStudente: nomeSep,
          cognomeStudente: cognomeSep,
        });
        setNecessitaDatiAulaStudio(false);
      }
      setUserRole(tipoUtenteScelto);
      setProfiloDaCompletare(false);
      mostraAlert('', t('profiloCompletato', lang) || 'Profilo completato con successo!');
    } catch (e) {
      mostraAlert(t('errore', lang), e.message);
    } finally {
      setSalvandoDatiAulaStudio(false);
    }
  };

  // ---- RICHIESTE "SONO UN INSEGNANTE" ----
  // Avvisa (notifica in app + push) chi può confermare gli insegnanti. Legge gli utenti
  // direttamente: durante "Completa profilo" la lista utenti può non essere ancora caricata.
  const avvisaChiConfermaInsegnanti = async () => {
    try {
      const snap = await getDocs(collection(db, 'users'));
      const destinatari = snap.docs
        .map((d) => ({ id: d.id, ...(d.data() as any) }))
        .filter((u) => !u.bloccato && haPermesso(u, 'puoConfermareInsegnanti', puoConfermareInsegnanti));
      const titolo = 'Nuova richiesta insegnante / طلب معلم جديد';
      const corpo = `${userName || user?.email} (${user?.email}) chiede di essere confermato come insegnante. Impostazioni → Richieste insegnanti.`;
      await Promise.all(destinatari.map(async (u) => {
        if ((u.notifichePrefs || {})[CATEGORIE_NOTIFICHE.RICHIESTA_INSEGNANTE] === false) return;
        await creaNotificaInApp(u.id, titolo, corpo, { richiestaInsegnanteUid: user.uid });
        if (u.pushToken) await inviaNotificaPush(u.pushToken, titolo, corpo, { richiestaInsegnanteUid: user.uid });
      }));
    } catch (e) {
      console.warn('Avviso richiesta insegnante non inviato:', e);
    }
  };

  const decidiRichiestaInsegnante = async (utente, conferma: boolean) => {
    try {
      await updateDoc(doc(db, 'users', utente.id), conferma
        ? { role: 'insegnante', richiestaInsegnante: 'confermata', richiestaInsegnanteDecisaDa: userName || user?.email, richiestaInsegnanteDecisaIl: new Date().toISOString() }
        // Rifiuto: torna alla schermata "Completa profilo" al prossimo accesso (potrà scegliere Studente).
        : { richiestaInsegnante: 'rifiutata', profiloCompleto: false, richiestaInsegnanteDecisaDa: userName || user?.email, richiestaInsegnanteDecisaIl: new Date().toISOString() });
      await registraAttivita(TIPI_REGISTRO.MODIFICA_RUOLO_UTENTE,
        conferma ? `${utente.nome || utente.email} confermato come insegnante` : `Richiesta insegnante di ${utente.nome || utente.email} rifiutata`);
      try {
        await creaNotificaInApp(utente.id,
          conferma ? 'Sei stato confermato come insegnante / تم تأكيدك كمعلم' : 'Richiesta insegnante rifiutata / تم رفض طلب المعلم',
          conferma
            ? 'Ora vedi le funzioni degli insegnanti (es. turni in Aula Studio). / يمكنك الآن استخدام وظائف المعلمين.'
            : 'Al prossimo accesso completa di nuovo il profilo. / عند الدخول القادم أكمل ملفك الشخصي من جديد.',
          {});
        if (utente.pushToken) {
          await inviaNotificaPush(utente.pushToken,
            conferma ? 'Sei stato confermato come insegnante' : 'Richiesta insegnante rifiutata', '', {});
        }
      } catch (e) {}
    } catch (e) {
      mostraAlert(t('errore', lang), e.message);
    }
  };

  // ---- COMPLETAMENTO DATI AULA STUDIO (per studenti già registrati prima di questa funzione) ----
  const completaDatiAulaStudioEsistente = async () => {
    if (!aulaStudioTipoScuolaScelto) {
      mostraAlert(t('attenzione', lang), t('aulaStudioSceglieTipoScuola', lang));
      return;
    }
    if (!classeScelta) {
      mostraAlert(t('attenzione', lang), t('aulaStudioScegliereClasse', lang));
      return;
    }
    if (!aulaStudioNumeroRegistroScelto.trim()) {
      mostraAlert(t('attenzione', lang), t('aulaStudioNumeroInClasse', lang) + ' obbligatorio.');
      return;
    }
    setSalvandoDatiAulaStudio(true);
    try {
      const { nome: nomeSep, cognome: cognomeSep } = separaNomeCognomeAulaStudio(userName);
      await salvaProfiloAulaStudio(db, user.uid, {
        tipoScuola: aulaStudioTipoScuolaScelto,
        classe: classeScelta,
        numeroRegistro: aulaStudioNumeroRegistroScelto.trim(),
        nomeStudente: nomeSep,
        cognomeStudente: cognomeSep,
      });
      setNecessitaDatiAulaStudio(false);
    } catch (e) {
      mostraAlert(t('errore', lang), e.message);
    } finally {
      setSalvandoDatiAulaStudio(false);
    }
  };

  // ---- CARICA DATI GENERALI (aule, prenotazioni, utenti, sezioni, manutenzione, notifiche) ----
  // Al primo avvio su un database vuoto il Direttore crea gli elenchi di partenza.
  const creaDatiIniziali = async () => {
    const vuota = async (nome: string) => (await getDocsFromServer(query(collection(db, nome), limit(1)))).empty;
    if (await vuota('aule')) {
      const auleIniziali = [
        { nome: 'Aula Magna', nomeAr: 'القاعة الكبرى', capienza: '120', sezione: 'Scuola Base', ordine: 0 },
        { nome: 'Laboratorio 1', nomeAr: 'المختبر ١', capienza: '25', sezione: 'Scuola Base', ordine: 1 },
        { nome: 'Aula 1A', nomeAr: 'فصل ١أ', capienza: '30', sezione: 'Scuola Base', ordine: 0 },
        { nome: 'Aula 2B', nomeAr: 'فصل ٢ب', capienza: '28', sezione: 'Scuola Base', ordine: 1 },
        { nome: 'Officina Meccanica', nomeAr: 'ورشة الميكانيكا', capienza: '20', sezione: 'Scuola Professionale', ordine: 0 },
        { nome: 'Lab Elettrico', nomeAr: 'مختبر الكهرباء', capienza: '18', sezione: 'Scuola Professionale', ordine: 1 },
        { nome: 'Sala Consiliare', nomeAr: 'قاعة المجلس', capienza: '50', sezione: 'Comuni', ordine: 0 },
        { nome: 'Sala Polifunzionale', nomeAr: 'القاعة متعددة الأغراض', capienza: '80', sezione: 'Comuni', ordine: 1 }
      ];
      for (const a of auleIniziali) await addDoc(collection(db, 'aule'), a);
    }
    if (await vuota('classi')) {
      for (let i = 0; i < CLASSI_DISPONIBILI.length; i++) await addDoc(collection(db, 'classi'), { nome: CLASSI_DISPONIBILI[i], ordine: i });
    }
    const snapSezioni = await getDocsFromServer(collection(db, 'sezioni'));
    if (snapSezioni.empty) {
      for (let i = 0; i < SEZIONI_INIZIALI.length; i++) await addDoc(collection(db, 'sezioni'), { nome: SEZIONI_INIZIALI[i], ordine: i });
    }
    if (!snapSezioni.docs.some((d) => (d.data() as any).speciale === 'aulaStudio')) {
      const ordineMax = snapSezioni.docs.reduce((max, d) => Math.max(max, (d.data() as any).ordine ?? 0), snapSezioni.empty ? SEZIONI_INIZIALI.length - 1 : -1);
      await addDoc(collection(db, 'sezioni'), { nome: 'Aula Studio', nomeAr: 'قاعة الدراسة', ordine: ordineMax + 1, speciale: 'aulaStudio' });
    }
  };

  // Sezioni fisse: ogni sezione riconosciuta riceve una CHIAVE permanente (base, professionale, tevt, comuni).
  // La chiave non cambia quando si rinomina la sezione e non permette di eliminarla. Una sola sezione per chiave.
  const assegnaChiaviSezioni = (elenco: any[]) => {
    const chiaviUsate = new Set<string>(elenco.filter((x) => x.chiave).map((x) => x.chiave));
    const daSalvare: { id: string; chiave: string }[] = [];
    const sezioni = [...elenco].sort((a, b) => (a.ordine ?? 0) - (b.ordine ?? 0)).map((x) => {
      if (x.chiave || x.speciale) return x;
      const k = chiaveSezione(x);
      if (!k || chiaviUsate.has(k)) return x;
      chiaviUsate.add(k);
      daSalvare.push({ id: x.id, chiave: k });
      return { ...x, chiave: k };
    });
    return { sezioni, daSalvare };
  };

  const datiAttivi = !!user && !emailNonVerificata && !profiloDaCompletare;
  // Chi gestisce vede anche l'ultimo anno; agli altri bastano le prenotazioni dal mese in corso.
  const vedeArchivioPrenotazioni = puoApprovarePrenotazioni(userRole) || puoGestireAule(userRole)
    || Object.values(utentiLista.find((u) => u.id === user?.uid)?.permessiSovrascritti || {}).some((v) => v === true);

  // Dati sempre aggiornati: si scaricano una volta, poi il database invia solo le modifiche.
  // (Prima ogni cambio di pagina riscaricava tutto.)
  const ascolta = (origine: any, ricevi: (elenco: any[]) => void) =>
    onSnapshot(
      origine,
      (snap: any) => {
        setErroreDati(false);
        ricevi(snap.docs.map((d: any) => ({ id: d.id, ...d.data() })));
      },
      (e: any) => {
        console.warn('Dati non aggiornati:', e);
        setErroreDati(true);
      }
    );
  const perOrdine = (a: any, b: any) => (a.ordine ?? 0) - (b.ordine ?? 0);

  useEffect(() => {
    if (!datiAttivi) return;
    if (userRole === 'gestore') creaDatiIniziali().catch((e) => console.warn('Dati iniziali non creati:', e));
    const chiusure = [
      ascolta(collection(db, 'aule'), (l) => setAule(l.sort(perOrdine))),
      ascolta(collection(db, 'classi'), (l) => setClassiLista(l.sort(perOrdine))),
      ascolta(collection(db, 'users'), setUtentiLista),
      ascolta(collection(db, 'allowed_domains'), (l) => {
        setDominiLista(l);
        // Copia letta dalle regole di sicurezza: il controllo del dominio vale anche fuori dall'app.
        if (puoGestireDominiEmail(userRole)) {
          const domini = l.map((d) => String(d.domain || '').toLowerCase()).filter(Boolean).sort();
          setDoc(doc(db, 'configurazione', 'dominiConsentiti'), { domini }).catch((e) => console.warn('Domini non sincronizzati:', e));
        }
      }),
      ascolta(collection(db, 'sezioni'), (l) => {
        const { sezioni, daSalvare } = assegnaChiaviSezioni(l);
        setSezioniLista(sezioni);
        if (userRole === 'gestore') {
          daSalvare.forEach((x) => updateDoc(doc(db, 'sezioni', x.id), { chiave: x.chiave }).catch((e) => console.warn('Chiave sezione non salvata:', e)));
        }
      }),
      ascolta(collection(db, 'manutenzione'), setManutenzioneLista),
      ascolta(query(collection(db, 'notifiche'), where('utenteId', '==', user.uid)), (l) =>
        setNotificheLista(l.sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || '')))),
    ];
    return () => chiusure.forEach((chiudi) => chiudi());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [datiAttivi, user?.uid, userRole]);

  useEffect(() => {
    if (!datiAttivi) return;
    const oggi = new Date();
    const dal = vedeArchivioPrenotazioni
      ? dataLocale(new Date(oggi.getFullYear() - 1, oggi.getMonth(), 1))
      : dataLocale(new Date(oggi.getFullYear(), oggi.getMonth(), 1));
    return ascolta(query(collection(db, 'prenotazioni'), where('data', '>=', dal)), setPrenotazioni);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [datiAttivi, user?.uid, vedeArchivioPrenotazioni]);

  // Ruolo cambiato o account bloccato mentre l'app è aperta: vale subito, senza rientrare.
  useEffect(() => {
    const io = utentiLista.find((u) => u.id === user?.uid);
    if (!io) return;
    if (io.bloccato === true) {
      handleLogout();
      setBlockedMessage(t('accountBloccatoMessaggio', lang));
      return;
    }
    if ((io.role || 'utente') !== userRole) setUserRole(io.role || 'utente');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [utentiLista, user?.uid]);

  /** Prenotazioni di un mese ('AAAA-MM') o di un anno ('AAAA') intero, anche più vecchie di quelle in memoria. */
  const leggiPrenotazioniPeriodo = async (periodo: string) => {
    if (!/^\d{4}(-\d{2})?$/.test(periodo)) return [];
    const snap = await getDocsFromServer(query(collection(db, 'prenotazioni'), where('data', '>=', periodo), where('data', '<', periodo + '~')));
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as any) }));
  };

  /** Elimina molti documenti a gruppi: più veloce, e ogni gruppo riesce o fallisce per intero. */
  const eliminaDocumenti = async (nomeCollezione: string, ids: string[]) => {
    for (let i = 0; i < ids.length; i += 400) {
      const gruppo = writeBatch(db);
      ids.slice(i, i + 400).forEach((id) => gruppo.delete(doc(db, nomeCollezione, id)));
      await gruppo.commit();
    }
  };

  useEffect(() => {
    const nonSottoscritto = onAuthStateChanged(auth, async (firebaseUser) => {
      if (!firebaseUser) {
        setUser(null);
        setInitializing(false);
        return;
      }
      try {
        const userDoc = await getDoc(doc(db, 'users', firebaseUser.uid));
        if (userDoc.exists()) {
          const datiUtente = userDoc.data();
          if (datiUtente.bloccato === true) {
            await signOut(auth);
            setUser(null);
            setInitializing(false);
            return;
          }
          // Controllo scadenza profilo temporaneo
          if (datiUtente.dataScadenza && String(datiUtente.dataScadenza).slice(0, 10) < dataLocale()) {
            await updateDoc(doc(db, 'users', firebaseUser.uid), { bloccato: true });
            await signOut(auth);
            setUser(null);
            setInitializing(false);
            return;
          }
          setUserRole(datiUtente.role || 'utente');
          setUserName(datiUtente.nome || firebaseUser.email);

          // Migrazione preferenze notifiche
          let prefs = datiUtente.notifichePrefs || {};
          if (!datiUtente.notifichePrefs) {
            const oldPrenotazioni = datiUtente.notifichePrenotazioni !== undefined ? datiUtente.notifichePrenotazioni : true;
            const oldSegnalazioni = datiUtente.notificheSegnalazioni !== undefined ? datiUtente.notificheSegnalazioni : true;
            prefs = {
              [CATEGORIE_NOTIFICHE.NUOVA_PRENOTAZIONE]: oldPrenotazioni,
              [CATEGORIE_NOTIFICHE.ESITO_PRENOTAZIONE]: oldPrenotazioni,
              [CATEGORIE_NOTIFICHE.NUOVA_SEGNALAZIONE]: oldSegnalazioni,
              [CATEGORIE_NOTIFICHE.INIZIO_LAVORO]: oldSegnalazioni,
              [CATEGORIE_NOTIFICHE.FINE_LAVORO]: oldSegnalazioni
            };
            try {
              await updateDoc(doc(db, 'users', firebaseUser.uid), { notifichePrefs: prefs });
            } catch (e) {}
          }
          setNotifichePrefs(prefs);

          const bypassVerificaEmail = datiUtente.creatoDaGestore === true;
          await aggiornaTokenVerifica(firebaseUser);
          setEmailNonVerificata(!firebaseUser.emailVerified && !bypassVerificaEmail);

          // Controllo profilo completo
          if (deveCompletareProfilo(datiUtente)) {
            setProfiloDaCompletare(true);
          } else {
            setProfiloDaCompletare(false);
          }
          setNecessitaDatiAulaStudio(datiUtente.role === 'studente' && !datiUtente.aulaStudioProfiloCompletato);
          try {
            const snapClassiPrecoce = await getDocs(collection(db, 'classi'));
            setClassiLista(snapClassiPrecoce.docs.map(d => ({ id: d.id, ...(d.data() as any) })).sort((a, b) => (a.ordine ?? 0) - (b.ordine ?? 0)));
          } catch (e) {}
        }
        setUser(firebaseUser);
      } catch (e) {
        console.error('Errore ripristino sessione salvata:', e);
        setUser(null);
      } finally {
        setInitializing(false);
      }
    });
    return nonSottoscritto;
  }, []);

  useEffect(() => {
    if (Platform.OS === 'web') return;
    (async () => {
      try {
        const supportato = await LocalAuthentication.hasHardwareAsync();
        const registrato = supportato && (await LocalAuthentication.isEnrolledAsync());
        setBiometricoDisponibile(!!registrato);
        const salvato = await AsyncStorage.getItem('biometricoAttivo');
        setBiometricoAttivo(salvato === 'true' && !!registrato);
      } catch (e) {
        console.warn('Impossibile verificare sensore impronta:', e);
      }
    })();
  }, []);

  useEffect(() => {
    if (!initializing && user && !emailNonVerificata && biometricoAttivo && !profiloDaCompletare) {
      setAppBloccata(true);
    }
  }, [initializing, user, emailNonVerificata, biometricoAttivo, profiloDaCompletare]);

  useEffect(() => {
    if (Platform.OS === 'web') return;
    let statoPrecedente = AppState.currentState;
    const sub = AppState.addEventListener('change', (nuovoStato) => {
      if (statoPrecedente.match(/inactive|background/) && nuovoStato === 'active') {
        if (user && !emailNonVerificata && biometricoAttivo && !profiloDaCompletare) {
          setAppBloccata(true);
        }
      }
      statoPrecedente = nuovoStato;
    });
    return () => sub.remove();
  }, [user, emailNonVerificata, biometricoAttivo, profiloDaCompletare]);

  const sbloccaConImpronta = async () => {
    try {
      const esito = await LocalAuthentication.authenticateAsync({
        promptMessage: t('sbloccoImprontaPrompt', lang),
        cancelLabel: t('annulla', lang),
        disableDeviceFallback: false
      });
      if (esito.success) setAppBloccata(false);
    } catch (e) {
      console.warn('Errore autenticazione biometrica:', e);
    }
  };

  const toggleBiometrico = async () => {
    if (!biometricoAttivo) {
      if (!biometricoDisponibile) {
        mostraAlert(t('attenzione', lang), t('sbloccoImprontaNonDisponibile', lang));
        return;
      }
      try {
        const esito = await LocalAuthentication.authenticateAsync({
          promptMessage: t('sbloccoImprontaPrompt', lang),
          cancelLabel: t('annulla', lang)
        });
        if (!esito.success) return;
      } catch (e) {
        return;
      }
      setBiometricoAttivo(true);
      await AsyncStorage.setItem('biometricoAttivo', 'true');
    } else {
      setBiometricoAttivo(false);
      await AsyncStorage.setItem('biometricoAttivo', 'false');
    }
  };

  useEffect(() => {
    if (!user || emailNonVerificata || profiloDaCompletare) return;
    (async () => {
      const token = await registraPushTokenDispositivo();
      if (token) {
        try { await updateDoc(doc(db, 'users', user.uid), { pushToken: token }); } catch (e) {}
      }
    })();
  }, [user, emailNonVerificata, profiloDaCompletare]);

  // Su web, dopo il login/completamento profilo (o cambio vista) la pagina
  // può restare scrollata in basso (es. per il focus lasciato su un input
  // della schermata precedente): la riportiamo sempre in cima.
  useEffect(() => {
    if (Platform.OS === 'web' && user && !emailNonVerificata && !profiloDaCompletare) {
      if (typeof window !== 'undefined' && window.scrollTo) {
        window.scrollTo(0, 0);
      }
    }
  }, [user, emailNonVerificata, profiloDaCompletare, vistaAttiva]);


  const creaNotificaInApp = async (destinatarioUid, titolo, corpo, extra) => {
    if (!destinatarioUid) return;
    await addDoc(collection(db, 'notifiche'), {
      utenteId: destinatarioUid,
      titolo,
      corpo,
      letta: false,
      createdAt: new Date().toISOString(),
      ...(extra || {})
    });
  };

  const inviaNotificaConPreferenza = async (destinatarioUid, categoria, titolo, corpo, extra) => {
    if (!destinatarioUid) return;
    const utente = utentiLista.find(u => u.id === destinatarioUid);
    if (!utente) return;
    const prefs = utente.notifichePrefs || {};
    if (prefs[categoria] === false) return;

    await creaNotificaInApp(destinatarioUid, titolo, corpo, extra);
    if (utente.pushToken) {
      await inviaNotificaPush(utente.pushToken, titolo, corpo, extra);
    }
  };

  const toggleNotifica = async (categoria) => {
    const nuovoValore = !notifichePrefs[categoria];
    setNotifichePrefs(prev => ({ ...prev, [categoria]: nuovoValore }));
    try {
      await updateDoc(doc(db, 'users', user.uid), {
        [`notifichePrefs.${categoria}`]: nuovoValore
      });
    } catch (e) {
      console.error('Errore aggiornamento preferenza notifica:', e);
      setNotifichePrefs(prev => ({ ...prev, [categoria]: !nuovoValore }));
    }
  };

  const segnaNotificaComeLetta = async (id) => {
    try {
      await updateDoc(doc(db, 'notifiche', id), { letta: true });
      setNotificheLista((prev) => prev.map((n) => (n.id === id ? { ...n, letta: true } : n)));
    } catch (e) {
      console.error('Errore aggiornamento notifica:', e);
    }
  };

  const segnaTutteLeNotificheComeLette = async () => {
    const nonLette = notificheLista.filter(n => !n.letta);
    for (const n of nonLette) {
      try { await updateDoc(doc(db, 'notifiche', n.id), { letta: true }); } catch (e) {}
    }
    setNotificheLista((prev) => prev.map(n => ({ ...n, letta: true })));
  };

  const eliminaNotifica = async (id) => {
    const eseguiCancellazione = async () => {
      try {
        await deleteDoc(doc(db, 'notifiche', id));
        setNotificheLista((prev) => prev.filter((n) => n.id !== id));
      } catch (e) {
        avvisaErrore('Errore eliminazione notifica', e, lang);
      }
    };
    if (Platform.OS === 'web') {
      if (window.confirm(t('sicuroDiCancellare', lang))) await eseguiCancellazione();
    } else {
      Alert.alert(t('conferma', lang), t('sicuroDiCancellare', lang), [{ text: t('annulla', lang) }, { text: t('cancella', lang), onPress: eseguiCancellazione }]);
    }
  };

  const notificheNonLette = notificheLista.filter(n => !n.letta).length;

  const onChangeDate = (event, selectedDate) => {
    setShowDatePicker(Platform.OS === 'ios');
    if (selectedDate) {
      setDataPrenotazioneObj(selectedDate);
      setDataPrenotazione(dataLocale(selectedDate));
    }
  };

  const onChangeDateWeb = (e) => {
    const valore = e.target.value;
    if (!valore) return;
    setDataPrenotazione(valore);
    setDataPrenotazioneObj(new Date(valore + 'T00:00:00'));
  };

  const onChangeDateFine = (event, selectedDate) => {
    setShowDatePickerFine(Platform.OS === 'ios');
    if (selectedDate) {
      setDataFineRipetizioneObj(selectedDate);
      setDataFineRipetizione(dataLocale(selectedDate));
    }
  };

  const onChangeDateFineWeb = (e) => {
    const valore = e.target.value;
    if (!valore) return;
    setDataFineRipetizione(valore);
    setDataFineRipetizioneObj(new Date(valore + 'T00:00:00'));
  };

  const toggleFascia = (fascia) => {
    if (fasceSelezionate.includes(fascia)) {
      setFasceSelezionate(fasceSelezionate.filter(f => f !== fascia));
    } else {
      setFasceSelezionate([...fasceSelezionate, fascia]);
    }
  };

  const aggiungiCampoPartecipante = () => setPartecipanti([...partecipanti, '']);
  const rimuoviCampoPartecipante = (idx) => {
    if (partecipanti.length === 1) return;
    setPartecipanti(partecipanti.filter((_, i) => i !== idx));
  };
  const modificaPartecipante = (idx, valore) => {
    const copia = [...partecipanti];
    copia[idx] = valore;
    setPartecipanti(copia);
  };

  const chiudiModalePrenotazione = () => {
    setAulaInPrenotazione(null);
    setFasceSelezionate([]);
    setMotivo('');
    setClasse('');
    setInsegnanteRiferimento('');
    setStudenteIPI(null);
    setPartecipanti(['']);
    setDataPrenotazione(dataLocale());
    setDataPrenotazioneObj(new Date());
    setShowDatePicker(false);
    setRipeti(false);
    setDataFineRipetizione('');
    setDataFineRipetizioneObj(new Date());
    setShowDatePickerFine(false);
  };

  const haConflittoUtente = (data, fasce) => {
    return prenotazioni.some((p) =>
      p.utenteEmail === user.email &&
      p.data === data &&
      p.stato !== 'Rifiutata' &&
      fasceSovrapposte(p.fasce, fasce)
    );
  };

  // Giorni di calendario tra oggi e la data scelta (entrambe portate a mezzanotte locale, per
  // evitare differenze dovute all'ora corrente) — usato per il controllo dei giorni minimi di
  // anticipo (regolePrenotazioneAule.anticipoMinimoGiorni). Volutamente indipendente dalle
  // utility "giorni lavorativi" di Aula Studio: qui non esistono giorni di chiusura settimanale.
  const calcolaGiorniAnticipo = (dataObj) => {
    const oggiMezzanotte = new Date();
    oggiMezzanotte.setHours(0, 0, 0, 0);
    const dataMezzanotte = new Date(dataObj);
    dataMezzanotte.setHours(0, 0, 0, 0);
    return Math.round((dataMezzanotte.getTime() - oggiMezzanotte.getTime()) / 86400000);
  };

  // Mostra l'avviso "troppo vicino alla data" con la scelta di inviare comunque una richiesta
  // speciale (stesso pattern conferma web/nativo già usato per le cancellazioni in questo file).
  // Se l'utente accetta, richiama eseguiInvioPrenotazione forzando l'invio come richiesta
  // speciale: finirà in Gestione Prenotazioni → ★ Speciali, da approvare esplicitamente da un
  // responsabile — nessuna prenotazione viene creata finché non viene accettata qui sotto.
  const mostraConfirmRichiestaSpecialeAnticipo = () => {
    const messaggio = t('avvisoAnticipoInsufficiente', lang, regolePrenotazioneAule.anticipoMinimoGiorni);
    if (Platform.OS === 'web') {
      if (typeof window !== 'undefined' && window.confirm(messaggio)) eseguiInvioPrenotazione(true);
    } else {
      Alert.alert(t('avvisoAnticipoInsufficienteTitolo', lang), messaggio, [
        { text: t('annulla', lang) },
        { text: t('inviaRichiestaSpeciale', lang), onPress: () => eseguiInvioPrenotazione(true) },
      ]);
    }
  };

  const inviaPrenotazione = async () => eseguiInvioPrenotazione(false);

  // forzaRichiestaSpeciale: true solo quando richiamata dalla conferma di
  // mostraConfirmRichiestaSpecialeAnticipo sopra — salta il blocco per anticipo insufficiente e
  // marca la prenotazione come richiesta speciale invece di procedere come prenotazione normale.
  const eseguiInvioPrenotazione = async (forzaRichiestaSpeciale) => {
    if (invioInCorso.current) return;
    if (isAulaSospesa(aulaInPrenotazione)) {
      mostraAlert(t('attenzione', lang), t('prenotazioniSospeseMessaggio', lang));
      return;
    }
    if (!motivo.trim() || fasceSelezionate.length === 0) {
      mostraAlert(t('attenzione', lang), t('compilaMotivoFascia', lang));
      return;
    }
    if (isSezioneProfessionale && !studenteIPI) {
      mostraAlert(t('attenzione', lang), t('studenteIPIObbligatorioMessaggio', lang));
      return;
    }
    if (isSezioneProfessionale && studenteIPI === 'si' && !classe.trim()) {
      mostraAlert(t('attenzione', lang), t('classeObbligatoriaMessaggio', lang));
      return;
    }
    if (ripeti && !dataFineRipetizione) {
      mostraAlert(t('attenzione', lang), t('dataFineRipetizioneObbligatoria', lang));
      return;
    }
    if (ripeti && dataFineRipetizione <= dataPrenotazione) {
      mostraAlert(t('attenzione', lang), t('dataFineDeveEssereSuccessiva', lang));
      return;
    }

    // Direttore ed Economo: nessuna attesa. Niente blocco per anticipo e prenotazione subito approvata.
    const autoApprova = approvazioneAutomatica(userRole);
    const anticipoInsufficiente = !autoApprova && calcolaGiorniAnticipo(dataPrenotazioneObj) < regolePrenotazioneAule.anticipoMinimoGiorni;
    if (anticipoInsufficiente && !forzaRichiestaSpeciale) {
      mostraConfirmRichiestaSpecialeAnticipo();
      return;
    }

    const dateDaPrenotare = ripeti
      ? generaDateRipetizione(dataPrenotazione, dataFineRipetizione)
      : [dataPrenotazione];

    const gruppoRipetizione = ripeti ? `${Date.now()}_${Math.random().toString(36).slice(2, 8)}` : null;
    const richiedeAutorizzazioneSpecialeRipetizione = ripeti && dataFineRipetizione > limiteNormaleStr;
    const richiedeAutorizzazioneSpeciale = !autoApprova && (richiedeAutorizzazioneSpecialeRipetizione || anticipoInsufficiente);
    // anticipoInsufficiente ha la precedenza come motivo mostrato al responsabile: i due casi si
    // escludono quasi sempre a vicenda, e se capitassero insieme è comunque quello più urgente.
    const motivoSpeciale = anticipoInsufficiente
      ? 'anticipoInsufficiente'
      : (richiedeAutorizzazioneSpecialeRipetizione ? 'ripetizioneOltreLimite' : null);

    let conflittoPersonale = false;
    let saltate = 0;
    let create = 0;

    invioInCorso.current = true;
    setInvioPrenotazione(true);
    try {
      for (const dataSingola of dateDaPrenotare) {
        const conflittoMio = haConflittoUtente(dataSingola, fasceSelezionate);
        const idCreata = await creaPrenotazioneAula(db, {
          aulaId: aulaInPrenotazione.id,
          aulaNome: aulaInPrenotazione.nome,
          sezione: sezioneSelezionata,
          data: dataSingola,
          fasce: fasceSelezionate,
          motivo: motivo.trim(),
          studenteIPI: isSezioneProfessionale ? studenteIPI : null,
          classe: isSezioneProfessionale && studenteIPI === 'si' ? classe.trim() : '',
          insegnanteRiferimento: insegnanteRiferimento.trim(),
          partecipanti: partecipanti.map(p => p.trim()).filter(p => p !== ''),
          utenteNome: userName,
          utenteEmail: user.email,
          stato: autoApprova ? 'Approvata' : 'In attesa',
          ...(gruppoRipetizione ? { gruppoRipetizione } : {}),
          ...(richiedeAutorizzazioneSpeciale ? { richiedeAutorizzazioneSpeciale: true, ...(motivoSpeciale ? { motivoSpeciale } : {}) } : {})
        });
        if (!idCreata) {
          saltate++;
          continue;
        }
        create++;
        if (conflittoMio) conflittoPersonale = true;

        await registraAttivita(
          TIPI_REGISTRO.CREAZIONE_PRENOTAZIONE,
          `Prenotazione per ${aulaInPrenotazione.nome} il ${dataSingola} fasce ${fasceSelezionate.join(', ')} da ${userName}`
        );
      }

      // Nessuna data libera: qualcuno ha prenotato prima. La finestra resta aperta per scegliere un altro orario.
      if (create === 0) {
        setFasceSelezionate([]);
        mostraAlert(t('attenzione', lang), lang === 'ar'
          ? 'تم حجز هذه القاعة للتو في هذا الوقت. اختر وقتًا آخر.'
          : 'Quest\'aula è appena stata prenotata in questo orario. Scegli un altro orario.');
        return;
      }

      // Notifica agli approvatori
      // Solo chi può approvare QUESTA prenotazione (reparto, classe, orario) riceve l'avviso.
      // Se prenota Direttore/Economo la prenotazione è già approvata: nessun avviso.
      const contestoNuova = contestoApprovazione({
        aulaId: aulaInPrenotazione.id,
        sezione: aulaInPrenotazione.sezione || sezioneSelezionata,
        fasce: fasceSelezionate,
      });
      const approvatori = autoApprova ? [] : utentiLista.filter(u =>
        u.id !== user.uid && puoApprovareUtenteQuesta(u, contestoNuova)
      );
      if (approvatori.length > 0) {
        const titoloIt = t('notificaNuovaRichiestaTitolo', 'it', aulaInPrenotazione.nome);
        const corpoIt = t('notificaNuovaRichiestaCorpo', 'it', userName, aulaInPrenotazione.nome, dataPrenotazione);
        const titoloAr = t('notificaNuovaRichiestaTitolo', 'ar', aulaInPrenotazione.nome);
        const corpoAr = t('notificaNuovaRichiestaCorpo', 'ar', userName, aulaInPrenotazione.nome, dataPrenotazione);
        const titolo = `${titoloIt} / ${titoloAr}`;
        const corpo = `${corpoIt}\n${corpoAr}`;
        const extra = { tipo: 'nuova_richiesta', aulaNome: aulaInPrenotazione.nome, data: dataPrenotazione };

        for (const approvatore of approvatori) {
          // La prenotazione è già salvata: un avviso non partito non deve farla sembrare fallita.
          await inviaNotificaConPreferenza(
            approvatore.id,
            CATEGORIE_NOTIFICHE.NUOVA_PRENOTAZIONE,
            titolo,
            corpo,
            extra
          ).catch((e) => console.warn('Avviso non inviato:', e));
        }
      }

      chiudiModalePrenotazione();

      if (ripeti) {
        const inviate = dateDaPrenotare.length - saltate;
        let msg = t('richiesteRipetuteInviate', lang, inviate);
        if (saltate > 0) msg += t('alcuneDateSaltate', lang, saltate);
        mostraAlert('', msg);
      } else if (conflittoPersonale) {
        mostraAlert(t('attenzione', lang), t('haiGiaUnaRichiesta', lang));
      } else {
        mostraAlert('', t(autoApprova ? 'prenotazioneConfermataAuto' : 'richiestaInviata', lang));
      }
    } catch (e) {
      avvisaErrore('Errore prenotazione', e, lang);
    } finally {
      invioInCorso.current = false;
      setInvioPrenotazione(false);
    }
  };

  const cambiaStatoPrenotazione = async (id, nuovoStato, utenteEmail, aulaNome, data, fasce) => {
    try {
      const aulaId = prenotazioni.find((p) => p.id === id)?.aulaId;
      const esito = await decidiPrenotazione(db, { id, aulaId, data, fasce }, nuovoStato);
      if (esito !== 'ok') {
        const ar = lang === 'ar';
        mostraAlert(t('attenzione', lang),
          esito === 'conflitto'
            ? (ar ? 'توجد حجز آخر موافق عليه لنفس القاعة في هذا الوقت. ارفض هذا الطلب أو احذف الحجز الآخر أولًا.' : 'Per quest\'aula c\'è già un\'altra prenotazione approvata in questo orario. Rifiuta questa richiesta oppure elimina prima l\'altra.')
            : esito === 'gia_decisa'
            ? (ar ? 'تم البت في هذا الطلب من قبل شخص آخر.' : 'Questa richiesta è già stata decisa da un\'altra persona.')
            : (ar ? 'تم حذف هذا الطلب.' : 'Questa richiesta non esiste più.'));
        return;
      }
    } catch (e) {
      avvisaErrore('Errore decisione prenotazione', e, lang);
      return;
    }
    const dettagliOrario = fasce && fasce.length > 0 ? fasce.join(', ') : '';
    const approvata = nuovoStato === 'Approvata';

    const tipoAzione = approvata ? TIPI_REGISTRO.APPROVAZIONE_PRENOTAZIONE : TIPI_REGISTRO.RIFIUTO_PRENOTAZIONE;
    await registraAttivita(
      tipoAzione,
      `Prenotazione per ${aulaNome} del ${data} (fasce ${dettagliOrario}) ${approvata ? 'approvata' : 'rifiutata'}`
    );

    const titoloIt = approvata ? t('notificaApprovataTitolo', 'it', aulaNome) : t('notificaRifiutataTitolo', 'it', aulaNome);
    const corpoIt = approvata ? t('notificaApprovataCorpo', 'it', aulaNome, data, dettagliOrario) : t('notificaRifiutataCorpo', 'it', aulaNome, data, dettagliOrario);
    const titoloAr = approvata ? t('notificaApprovataTitolo', 'ar', aulaNome) : t('notificaRifiutataTitolo', 'ar', aulaNome);
    const corpoAr = approvata ? t('notificaApprovataCorpo', 'ar', aulaNome, data, dettagliOrario) : t('notificaRifiutataCorpo', 'ar', aulaNome, data, dettagliOrario);
    const titolo = `${titoloIt} / ${titoloAr}`;
    const corpo = `${corpoIt}\n${corpoAr}`;

    const destinatario = utentiLista.find((u) => u.email === utenteEmail);
    if (destinatario) {
      await inviaNotificaConPreferenza(
        destinatario.id,
        CATEGORIE_NOTIFICHE.ESITO_PRENOTAZIONE,
        titolo,
        corpo,
        { tipo: approvata ? 'approvazione' : 'rifiuto', prenotazioneId: id, aulaNome, data, fasce: fasce || [] }
      ).catch((e) => console.warn('Avviso non inviato:', e));
    }
  };

  const eliminaPrenotazione = async (id) => {
    const eseguiCancellazione = async () => {
      try {
        await deleteDoc(doc(db, 'prenotazioni', id));
        mostraAlert('', t('cancellata', lang));
      } catch (e) {
        avvisaErrore('Errore', e, lang);
      }
    };
    if (Platform.OS === 'web') {
      if (window.confirm(t('sicuroDiCancellare', lang))) await eseguiCancellazione();
    } else {
      Alert.alert(t('conferma', lang), t('sicuroDiCancellare', lang), [{ text: t('annulla', lang) }, { text: t('cancella', lang), onPress: eseguiCancellazione }]);
    }
  };

  const eliminaGruppoPrenotazioni = async (gruppoRipetizione) => {
    const daEliminare = prenotazioni.filter((p) => p.gruppoRipetizione === gruppoRipetizione);
    if (daEliminare.length === 0) return;
    const eseguiCancellazione = async () => {
      try {
        await eliminaDocumenti('prenotazioni', daEliminare.map((p) => p.id));
        mostraAlert('', t('cancellata', lang));
      } catch (e) {
        avvisaErrore('Errore', e, lang);
      }
    };
    const messaggioConferma = t('eliminareGruppoConferma', lang, daEliminare.length);
    if (Platform.OS === 'web') {
      if (window.confirm(messaggioConferma)) await eseguiCancellazione();
    } else {
      Alert.alert(t('conferma', lang), messaggioConferma, [{ text: t('annulla', lang) }, { text: t('cancella', lang), onPress: eseguiCancellazione }]);
    }
  };

  const apriNuovaAula = () => {
    setAulaInModifica(null);
    setNomeNuovaAula('');
    setNomeNuovaAulaAr('');
    setCapienzaNuovaAula('');
    setPassaATevtNuovaAula(false);
    setModalNuovaAula(true);
  };

  const apriModificaAula = (aula) => {
    setAulaInModifica(aula);
    setNomeNuovaAula(aula.nome);
    setNomeNuovaAulaAr(aula.nomeAr || '');
    setCapienzaNuovaAula(String(aula.capienza));
    setPassaATevtNuovaAula(aulaPassaATevtDopoLimite(aula));
    setModalNuovaAula(true);
  };

  const sezioneProfessionaleSel = chiaveDaNomeSezione(sezioneSelezionata, sezioniLista) === 'professionale';
  const salvaAula = async () => {
    if (!nomeNuovaAula.trim() || !capienzaNuovaAula.trim()) {
      mostraAlert(t('attenzione', lang), t('inserisciNomeCapienza', lang));
      return;
    }
    try {
      if (aulaInModifica) {
        await updateDoc(doc(db, 'aule', aulaInModifica.id), {
          nome: nomeNuovaAula.trim(),
          nomeAr: nomeNuovaAulaAr.trim(),
          capienza: capienzaNuovaAula.trim(),
          ...(sezioneProfessionaleSel ? { passaATevt: passaATevtNuovaAula } : {})
        });
        await registraAttivita(
          TIPI_REGISTRO.MODIFICA_AULA,
          `Aula ${nomeNuovaAula.trim()} modificata (capienza ${capienzaNuovaAula.trim()})`
        );
      } else {
        const auleSezione = aule.filter((a) => a.sezione === sezioneSelezionata);
        await addDoc(collection(db, 'aule'), {
          nome: nomeNuovaAula.trim(),
          nomeAr: nomeNuovaAulaAr.trim(),
          capienza: capienzaNuovaAula.trim(),
          sezione: sezioneSelezionata,
          ordine: auleSezione.length,
          ...(sezioneProfessionaleSel ? { passaATevt: passaATevtNuovaAula } : {})
        });
        await registraAttivita(
          TIPI_REGISTRO.AGGIUNTA_AULA,
          `Aula ${nomeNuovaAula.trim()} creata (capienza ${capienzaNuovaAula.trim()}) nella sezione ${risolviNomeSezione(sezioneSelezionata, lang)}`
        );
      }
      setModalNuovaAula(false);
      setAulaInModifica(null);
    } catch (e) {
      avvisaErrore('Errore', e, lang);
    }
  };

  // Chi vede una voce della Home: si può nascondere agli studenti e/o agli insegnanti (Impostazioni → Aule).
  // Campi "nascosta…" in negativo, così le sezioni già esistenti restano visibili a tutti.
  const impostaVisibilitaSezione = async (sez: any, campo: 'nascostaStudenti' | 'nascostaInsegnanti', nascondi: boolean) => {
    try {
      await updateDoc(doc(db, 'sezioni', sez.id), { [campo]: nascondi });
      await registraAttivita(
        TIPI_REGISTRO.MODIFICA_AULA,
        `${sez.nome}: ${nascondi ? 'nascosta' : 'visibile'} ${campo === 'nascostaStudenti' ? 'agli studenti' : 'agli insegnanti'} nella Home`
      );
    } catch (e: any) {
      mostraAlert(t('errore', lang), e?.message || 'Errore');
    }
  };

  const impostaSospensione = async (collezione: 'sezioni' | 'aule' | 'classi', id: string, nome: string, sospendi: boolean) => {
    try {
      await updateDoc(doc(db, collezione, id), { sospesa: sospendi });
      await registraAttivita(
        TIPI_REGISTRO.MODIFICA_AULA,
        `Prenotazioni ${sospendi ? 'sospese' : 'riattivate'}: ${nome}`
      );
    } catch (e) {
      avvisaErrore('Errore sospensione prenotazioni', e, lang);
    }
  };

  const impostaSospensioneAulaStudio = async (sospendi: boolean) => {
    try {
      await salvaAulaStudioPrenotazioniAttive(db, 'medie', !sospendi);
      await salvaAulaStudioPrenotazioniAttive(db, 'ipi', !sospendi);
      await registraAttivita(TIPI_REGISTRO.MODIFICA_AULA, `Prenotazioni Aula Studio ${sospendi ? 'sospese' : 'riattivate'}`);
    } catch (e) {
      avvisaErrore('Errore sospensione Aula Studio', e, lang);
    }
  };

  const eliminaAula = async (id) => {
    const esegui = async () => {
      const aula = aule.find(a => a.id === id);
      await deleteDoc(doc(db, 'aule', id));
      if (aula) {
        await registraAttivita(
          TIPI_REGISTRO.ELIMINAZIONE_AULA,
          `Aula ${aula.nome} eliminata`
        );
      }
    };
    if (Platform.OS === 'web') {
      if (window.confirm(t('eliminareAulaConferma', lang))) await esegui();
    } else {
      Alert.alert(t('conferma', lang), t('eliminareAulaConferma', lang), [{ text: t('annulla', lang) }, { text: t('elimina', lang), onPress: esegui }]);
    }
  };

  const spostaAula = async (aulaId, direzione) => {
    const auleSezione = aule.filter((a) => a.sezione === sezioneSelezionata).sort((a, b) => (a.ordine ?? 0) - (b.ordine ?? 0));
    const index = auleSezione.findIndex((a) => a.id === aulaId);
    const targetIndex = direzione === 'su' ? index - 1 : index + 1;
    if (targetIndex < 0 || targetIndex >= auleSezione.length) return;

    const nuovaSottoLista = [...auleSezione];
    const temp = nuovaSottoLista[index];
    nuovaSottoLista[index] = nuovaSottoLista[targetIndex];
    nuovaSottoLista[targetIndex] = temp;

    const auleAggiornate = aule.map((a) => {
      const foundInSub = nuovaSottoLista.find((sub) => sub.id === a.id);
      if (foundInSub) {
        return { ...a, ordine: nuovaSottoLista.indexOf(foundInSub) };
      }
      return a;
    }).sort((a, b) => (a.ordine ?? 0) - (b.ordine ?? 0));

    setAule(auleAggiornate);

    try {
      for (let i = 0; i < nuovaSottoLista.length; i++) {
        await updateDoc(doc(db, 'aule', nuovaSottoLista[i].id), { ordine: i });
      }
    } catch (e) {
      avvisaErrore('Errore aggiornamento ordine aule', e, lang);
    }
  };

  const apriBloccaAula = (aula) => {
    setAulaDaBloccare(aula);
    setDataInizioBlocco('');
    setDataInizioBloccoObj(new Date());
    setDataFineBlocco('');
    setDataFineBloccoObj(new Date());
    setMotivoBlocco('');
    setModalBloccoAula(true);
  };

  const chiudiBloccaAula = () => {
    setModalBloccoAula(false);
    setAulaDaBloccare(null);
    setDataInizioBlocco('');
    setDataFineBlocco('');
    setMotivoBlocco('');
    setShowDatePickerBloccoInizio(false);
    setShowDatePickerBloccoFine(false);
  };

  const onChangeDateBloccoInizio = (event, selectedDate) => {
    setShowDatePickerBloccoInizio(Platform.OS === 'ios');
    if (selectedDate) {
      setDataInizioBloccoObj(selectedDate);
      setDataInizioBlocco(dataLocale(selectedDate));
    }
  };
  const onChangeDateBloccoInizioWeb = (e) => {
    const valore = e.target.value;
    if (!valore) return;
    setDataInizioBlocco(valore);
    setDataInizioBloccoObj(new Date(valore + 'T00:00:00'));
  };
  const onChangeDateBloccoFine = (event, selectedDate) => {
    setShowDatePickerBloccoFine(Platform.OS === 'ios');
    if (selectedDate) {
      setDataFineBloccoObj(selectedDate);
      setDataFineBlocco(dataLocale(selectedDate));
    }
  };
  const onChangeDateBloccoFineWeb = (e) => {
    const valore = e.target.value;
    if (!valore) return;
    setDataFineBlocco(valore);
    setDataFineBloccoObj(new Date(valore + 'T00:00:00'));
  };

  const confermaBloccoAula = async () => {
    if (!dataInizioBlocco || !dataFineBlocco) {
      mostraAlert(t('attenzione', lang), t('compilaDateBlocco', lang));
      return;
    }
    if (dataFineBlocco < dataInizioBlocco) {
      mostraAlert(t('attenzione', lang), t('dataFineBloccoSuccessiva', lang));
      return;
    }
    if (!motivoBlocco.trim()) {
      mostraAlert(t('attenzione', lang), t('motivoBloccoObbligatorio', lang));
      return;
    }

    const giorni = elencoGiorni(dataInizioBlocco, dataFineBlocco, 1, 731);
    if (giorni.length >= 731) {
      mostraAlert(t('attenzione', lang), t('troppiGiorniBlocco', lang));
      return;
    }

    const gruppoBlocco = `blocco_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;

    try {
      let gruppo = writeBatch(db);
      for (let i = 0; i < giorni.length; i++) {
        const dataGiorno = giorni[i];
        gruppo.set(doc(collection(db, 'prenotazioni')), {
          aulaId: aulaDaBloccare.id,
          aulaNome: aulaDaBloccare.nome,
          sezione: aulaDaBloccare.sezione,
          data: dataGiorno,
          fasce: FASCE_ORARIE,
          motivo: motivoBlocco.trim(),
          classe: '',
          partecipanti: [],
          utenteNome: t('bloccatoDalGestore', lang),
          utenteEmail: user.email,
          stato: 'Approvata',
          bloccoGestore: true,
          gruppoRipetizione: gruppoBlocco
        });
        if ((i + 1) % 400 === 0) {
          await gruppo.commit();
          gruppo = writeBatch(db);
        }
      }
      await gruppo.commit();
      chiudiBloccaAula();
      mostraAlert('', t('bloccoCreato', lang, giorni.length));
    } catch (e) {
      avvisaErrore('Errore blocco aula', e, lang);
    }
  };

  const aggiungiSezione = async () => {
    if (!nuovaSezioneNome.trim()) return;
    await addDoc(collection(db, 'sezioni'), {
      nome: nuovaSezioneNome.trim(),
      nomeAr: nuovaSezioneNomeAr.trim(),
      ordine: sezioniLista.length
    });
    setNuovaSezioneNome('');
    setNuovaSezioneNomeAr('');
    setModalNuovaSezione(false);
  };

  const chiudiModaleNuovaSezione = () => {
    setModalNuovaSezione(false);
    setNuovaSezioneNome('');
    setNuovaSezioneNomeAr('');
  };

  const apriModificaSezione = (sez) => {
    setSezioneInModifica(sez);
    setNomeSezioneInModifica(sez.nome);
    setNomeSezioneInModificaAr(sez.nomeAr || '');
    setModalModificaSezione(true);
  };

  const salvaSezioneModificata = async () => {
    if (!nomeSezioneInModifica.trim() || !sezioneInModifica) return;
    try {
      await updateDoc(doc(db, 'sezioni', sezioneInModifica.id), {
        nome: nomeSezioneInModifica.trim(),
        nomeAr: nomeSezioneInModificaAr.trim()
      });
      setModalModificaSezione(false);
      setSezioneInModifica(null);
    } catch (e) {
      avvisaErrore('Errore modifica sezione', e, lang);
    }
  };

  const eliminaSezione = async (id) => {
    // Le 4 sezioni fisse (con chiave) si possono rinominare ma non eliminare.
    if (sezioniLista.find((x) => x.id === id)?.chiave) return;
    const esegui = async () => {
      await deleteDoc(doc(db, 'sezioni', id));
    };
    if (Platform.OS === 'web') {
      if (window.confirm(t('eliminareSezioneConferma', lang))) await esegui();
    } else {
      Alert.alert(t('conferma', lang), t('eliminareSezioneConferma', lang), [{ text: t('annulla', lang) }, { text: t('elimina', lang), onPress: esegui }]);
    }
  };

  const spostaSezione = async (index, direzione) => {
    const targetIndex = direzione === 'su' ? index - 1 : index + 1;
    if (targetIndex < 0 || targetIndex >= sezioniLista.length) return;

    const nuovaLista = [...sezioniLista];
    const temp = nuovaLista[index];
    nuovaLista[index] = nuovaLista[targetIndex];
    nuovaLista[targetIndex] = temp;

    setSezioniLista(nuovaLista);

    try {
      for (let i = 0; i < nuovaLista.length; i++) {
        await updateDoc(doc(db, 'sezioni', nuovaLista[i].id), { ordine: i });
      }
    } catch (e) {
      avvisaErrore('Errore aggiornamento ordine sezioni', e, lang);
    }
  };

  const impostaRuoloUtente = async (uid, nuovoRuolo) => {
    const utenteTarget = utentiLista.find((u) => u.id === uid);
    if (userRole !== 'gestore' && (nuovoRuolo === 'gestore' || utenteTarget?.role === 'gestore' || uid === user?.uid)) {
      mostraAlert(t('attenzione', lang), lang === 'ar'
        ? 'فقط المدير يمكنه تعيين مدير أو تغيير دور مدير، ولا يمكنك تغيير دورك بنفسك.'
        : 'Solo il Direttore può nominare o cambiare un Direttore, e nessuno può cambiare il proprio ruolo.');
      setUtenteRuoloModalTarget(null);
      return;
    }
    if (utenteTarget && utenteTarget.role === 'gestore' && nuovoRuolo !== 'gestore') {
      const altriGestori = utentiLista.filter((u) => u.role === 'gestore' && u.id !== uid);
      if (altriGestori.length === 0) {
        mostraAlert(t('attenzione', lang), t('nonPuoiRimuovereUltimoGestore', lang));
        setUtenteRuoloModalTarget(null);
        return;
      }
    }
    // Il Ruolo è l'unica fonte di verità: se diventa 'studente', la sezione profilo
    // (anno scolastico/classe) si attiva automaticamente in base a questo campo.
    const aggiornamentoRuolo = { role: nuovoRuolo };
    try {
      await updateDoc(doc(db, 'users', uid), aggiornamentoRuolo);
    } catch (e) {
      avvisaErrore('Errore cambio ruolo', e, lang);
      return;
    }
    const vecchioRuolo = utenteTarget?.role || 'utente';
    await registraAttivita(
      TIPI_REGISTRO.MODIFICA_RUOLO_UTENTE,
      `Ruolo di ${utenteTarget?.nome || utenteTarget?.email} cambiato da ${etichettaRuolo(vecchioRuolo, lang)} a ${etichettaRuolo(nuovoRuolo, lang)}`
    );
    setUtenteRuoloModalTarget(null);
    // Se il ruolo modificato è quello dell'utente aperto nella Modale Modifica Profilo,
    // aggiorna anche quello stato così il campo Ruolo riflette subito il nuovo valore.
    setUtenteProfiloModifica(prev => (prev && prev.id === uid ? { ...prev, role: nuovoRuolo } : prev));
  };

  const generaPasswordCasuale = () => {
    const charset = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789!@#$%';
    let pwd = '';
    for (let i = 0; i < 12; i++) {
      pwd += charset[Math.floor(Math.random() * charset.length)];
    }
    setNuovoUtentePassword(pwd);
  };

  const aggiungiUtenteManuale = async () => {
    if (!nuovoUtenteNome.trim() || !nuovoUtenteEmail.trim() || !nuovoUtentePassword.trim()) {
      mostraAlert(t('attenzione', lang), t('inserisciNomeEmailPassword', lang));
      return;
    }
    if (nuovoUtentePassword.trim().length < 6) {
      mostraAlert(t('attenzione', lang), t('passwordTroppoCorta', lang));
      return;
    }

    const nomeAppSecondaria = `secondaria-${Date.now()}`;
    const appSecondaria = initializeApp(firebaseConfig, nomeAppSecondaria);
    const authSecondaria = getAuth(appSecondaria);
    const emailPulita = nuovoUtenteEmail.trim().toLowerCase();

    // Gestione ruolo personalizzato: se il ruolo scelto non è tra quelli standard, lo salviamo come personalizzato
    const ruoloFinale = RUOLI_TUTTI.includes(nuovoUtenteRuolo) ? nuovoUtenteRuolo : 'utente';
    const ruoloPersonalizzato = RUOLI_TUTTI.includes(nuovoUtenteRuolo) ? null : nuovoUtenteRuolo;

    try {
      const res = await createUserWithEmailAndPassword(authSecondaria, emailPulita, nuovoUtentePassword.trim());
      await setDoc(doc(db, 'users', res.user.uid), {
        nome: nuovoUtenteNome.trim(),
        email: emailPulita,
        role: ruoloFinale,
        emailVerified: true,
        creatoDaGestore: true,
        primoAccessoEffettuato: false,
        createdAt: new Date().toISOString(),
        notifichePrefs: {
          [CATEGORIE_NOTIFICHE.NUOVA_PRENOTAZIONE]: true,
          [CATEGORIE_NOTIFICHE.ESITO_PRENOTAZIONE]: true,
          [CATEGORIE_NOTIFICHE.NUOVA_SEGNALAZIONE]: true,
          [CATEGORIE_NOTIFICHE.INIZIO_LAVORO]: true,
          [CATEGORIE_NOTIFICHE.FINE_LAVORO]: true
        },
        // NUOVI CAMPI PROFILO
        annoScolastico: null,
        dataNascita: null,
        classe: null,
        // Chi riceve dal gestore un ruolo diverso da utente/studente/insegnante
        // non passa dalla scelta Studente/Insegnante (che sovrascriverebbe il ruolo).
        profiloCompleto: !deveCompletareProfilo({ role: ruoloFinale, rolePersonalizzato: ruoloPersonalizzato }),
        rolePersonalizzato: ruoloPersonalizzato,
        dataScadenza: isTemporaneo ? dataScadenzaUtente : null
      });
      try {
        await sendPasswordResetEmail(authSecondaria, emailPulita);
      } catch (mailErr) {
        console.warn('Utente creato ma invio email di invito fallito:', mailErr);
      }
      await registraAttivita(
        TIPI_REGISTRO.CREAZIONE_UTENTE,
        `Utente ${nuovoUtenteNome.trim()} creato con ruolo ${etichettaRuolo(ruoloFinale, lang)}${ruoloPersonalizzato ? ' (' + ruoloPersonalizzato + ')' : ''}${isTemporaneo ? ' (temporaneo fino al ' + dataScadenzaUtente + ')' : ''}`
      );
      setNuovoUtenteNome('');
      setNuovoUtenteEmail('');
      setNuovoUtentePassword('');
      setNuovoUtenteRuolo('utente');
      setNuovoRuoloPersonalizzatoAttivo(false);
      setIsTemporaneo(false);
      setDataScadenzaUtente('');
      setModalAggiungiUtente(false);
      mostraAlert('', t('accountCreatoConSuccesso', lang));
    } catch (e) {
      console.error('Errore creazione account da Gestore:', e);
      mostraAlert(t('attenzione', lang), e.code === 'auth/email-already-in-use' ? t('emailGiaRegistrata', lang) : t('erroreCreazioneAccount', lang));
    } finally {
      try { await signOut(authSecondaria); } catch (err) {}
      try { await deleteApp(appSecondaria); } catch (err) {}
    }
  };

  const rinviaInvitoUtente = async (targetEmail) => {
    try {
      await sendPasswordResetEmail(auth, targetEmail);
      mostraAlert('', t('invitoRinviato', lang));
    } catch (e) {
      mostraAlert(t('errore', lang), e.message);
    }
  };

  const eliminaUtenteDallaLista = (u) => {
    const esegui = async () => {
      try {
        // MODIFICATO: prima si cancellava solo la scheda Firestore, lasciando
        // attivo l'accesso su Firebase Authentication. Ora si chiama la
        // funzione serverless (Vercel) che, con l'Admin SDK, cancella
        // DAVVERO anche l'account di accesso.
        const idToken = await auth.currentUser.getIdToken();
        const risposta = await fetch(DELETE_USER_API_URL, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${idToken}` },
          body: JSON.stringify({ targetUid: u.id }),
        });
        const risultato = await risposta.json().catch(() => ({}));
        if (!risposta.ok) {
          throw new Error(risultato.error || 'Eliminazione non riuscita');
        }
        await registraAttivita(
          TIPI_REGISTRO.ELIMINAZIONE_UTENTE,
          `Utente ${u.nome} eliminato definitivamente (account + lista)`
        );
        mostraAlert('', t('utenteRimossoDallaLista', lang));
      } catch (e) {
        mostraAlert(t('errore', lang), e.message);
      }
    };
    const messaggio = t('confermaEliminaUtenteMessaggio', lang, u.nome);
    if (Platform.OS === 'web') {
      if (window.confirm(messaggio)) esegui();
    } else {
      Alert.alert(t('conferma', lang), messaggio, [{ text: t('annulla', lang) }, { text: t('eliminaUtenteAzione', lang), onPress: esegui }]);
    }
  };

  const aggiungiDominio = async () => {
    if (!nuovoDominio.trim()) return;
    await addDoc(collection(db, 'allowed_domains'), { domain: nuovoDominio.trim().toLowerCase().replace('@', '') });
    await registraAttivita(
      TIPI_REGISTRO.AGGIUNTA_DOMINIO,
      `Dominio ${nuovoDominio.trim().toLowerCase()} aggiunto`
    );
    setNuovoDominio('');
  };

  const rimuoviDominio = async (id) => {
    const dominio = dominiLista.find(d => d.id === id);
    await deleteDoc(doc(db, 'allowed_domains', id));
    if (dominio) {
      await registraAttivita(
        TIPI_REGISTRO.RIMOZIONE_DOMINIO,
        `Dominio ${dominio.domain} rimosso`
      );
    }
  };

  const aggiungiClasse = async () => {
    if (!nuovaClasseNome.trim()) return;
    if (classeInModifica) {
      await updateDoc(doc(db, 'classi', classeInModifica.id), { nome: nuovaClasseNome.trim(), tipo: nuovaClasseTipo, capienza: nuovaClasseCapienza.trim(), anno: nuovaClasseTipo === 'ipi' ? nuovaClasseAnno : '' });
      await registraAttivita(TIPI_REGISTRO.MODIFICA_CLASSE, `Classe ${classeInModifica.nome} rinominata in ${nuovaClasseNome.trim()}`);
      setClasseInModifica(null);
    } else {
      await addDoc(collection(db, 'classi'), { nome: nuovaClasseNome.trim(), tipo: nuovaClasseTipo, ordine: classiLista.length, capienza: nuovaClasseCapienza.trim(), anno: nuovaClasseTipo === 'ipi' ? nuovaClasseAnno : '' });
      await registraAttivita(TIPI_REGISTRO.AGGIUNTA_CLASSE, `Classe ${nuovaClasseNome.trim()} aggiunta`);
    }
    setNuovaClasseNome('');
    setNuovaClasseTipo('medie');
    setNuovaClasseCapienza('');
    setNuovaClasseAnno('');
    setMostraFormAggiungiClasse(false);
  };

  const avviaModificaClasse = (classeItem) => {
    setClasseInModifica(classeItem);
    setNuovaClasseNome(classeItem.nome);
    setNuovaClasseTipo(classeItem.tipo === 'ipi' ? 'ipi' : 'medie');
    setNuovaClasseCapienza(classeItem.capienza ? String(classeItem.capienza) : '');
    setNuovaClasseAnno(classeItem.anno ? String(classeItem.anno) : '');
    setMostraFormAggiungiClasse(true);
  };

  const annullaModificaClasse = () => {
    setClasseInModifica(null);
    setNuovaClasseNome('');
    setNuovaClasseTipo('medie');
    setNuovaClasseCapienza('');
    setNuovaClasseAnno('');
    setMostraFormAggiungiClasse(false);
  };

  const eliminaClasse = async (id) => {
    const classeItem = classiLista.find(c => c.id === id);
    const esegui = async () => {
      await deleteDoc(doc(db, 'classi', id));
      if (classeItem) {
        await registraAttivita(TIPI_REGISTRO.ELIMINAZIONE_CLASSE, `Classe ${classeItem.nome} eliminata`);
      }
    };
    if (Platform.OS === 'web') {
      if (window.confirm(t('confermaEliminazioneClasse', lang))) esegui();
    } else {
      Alert.alert(t('conferma', lang), t('confermaEliminazioneClasse', lang), [{ text: t('annulla', lang) }, { text: t('eliminaUtenteAzione', lang), onPress: esegui }]);
    }
  };

  // Classifica in blocco tutte le classi ancora "Da classificare" col tipo scelto (Medie/IPI)
  const classificaClassiNonAssegnate = async (tipoScelto) => {
    const classiDaClassificare = classiLista.filter((c) => c.tipo !== 'medie' && c.tipo !== 'ipi');
    if (classiDaClassificare.length === 0) return;
    const esegui = async () => {
      for (const c of classiDaClassificare) {
        await updateDoc(doc(db, 'classi', c.id), { tipo: tipoScelto });
      }
      await registraAttivita(TIPI_REGISTRO.MODIFICA_CLASSE, `${classiDaClassificare.length} classi classificate come ${tipoScelto === 'ipi' ? 'IPI' : 'Medie'}`);
    };
    const messaggioConferma = t('confermaClassificaClassiBulk', lang, classiDaClassificare.length, tipoScelto === 'ipi' ? 'IPI' : 'Medie');
    if (Platform.OS === 'web') {
      if (window.confirm(messaggioConferma)) esegui();
    } else {
      Alert.alert(t('conferma', lang), messaggioConferma, [{ text: t('annulla', lang) }, { text: t('conferma', lang), onPress: esegui }]);
    }
  };

   const eseguiResetPrenotazioni = async () => {
    const effettuaReset = async () => {
      try {
        const daEliminare = await leggiPrenotazioniPeriodo(resetModalita === 'mensile' ? resetMeseSelezionato : resetAnnoSelezionato);
        await eliminaDocumenti('prenotazioni', daEliminare.map((p) => p.id));
        mostraAlert('', t('resetCompletato', lang));
      } catch (e) {
        console.error('Errore durante il reset:', e);
        mostraAlert(t('errore', lang), e.message);
      }
    };
    if (Platform.OS === 'web') {
      if (window.confirm(t('confermaResetMessaggio', lang))) {
        await effettuaReset();
      }
    } else {
      Alert.alert(t('confermaResetTitolo', lang), t('confermaResetMessaggio', lang), [
        { text: t('annulla', lang), style: 'cancel' },
        { text: t('conferma', lang), style: 'destructive', onPress: effettuaReset }
      ]);
    }
  };

  const eseguiBloccoUtenti = async (vuoleBloccare) => {
    const effettua = async () => {
      try {
        const utentiTarget = utentiLista.filter((u) => {
          if (!u.createdAt) return false;
          if (u.email === user.email) return false;
          if (u.role === 'gestore' && userRole !== 'gestore') return false; // solo il Direttore blocca un Direttore
          return bloccaModalita === 'mensile'
            ? u.createdAt.startsWith(bloccaMeseSelezionato)
            : u.createdAt.startsWith(bloccaAnnoSelezionato);
        });
        for (const u of utentiTarget) {
          await updateDoc(doc(db, 'users', u.id), { bloccato: vuoleBloccare });
        }
        mostraAlert('', vuoleBloccare ? t('bloccoUtentiCompletato', lang, utentiTarget.length) : t('sbloccoUtentiCompletato', lang, utentiTarget.length));
      } catch (e) {
        console.error('Errore durante il blocco/sblocco utenti:', e);
        mostraAlert(t('errore', lang), e.message);
      }
    };
    const titolo = vuoleBloccare ? t('confermaBloccoUtentiTitolo', lang) : t('confermaSbloccoUtentiTitolo', lang);
    const messaggio = vuoleBloccare ? t('confermaBloccoUtentiMessaggio', lang) : t('confermaSbloccoUtentiMessaggio', lang);
    if (Platform.OS === 'web') {
      if (window.confirm(messaggio)) await effettua();
    } else {
      Alert.alert(titolo, messaggio, [
        { text: t('annulla', lang), style: 'cancel' },
        { text: t('conferma', lang), style: 'destructive', onPress: effettua }
      ]);
    }
  };

  const eseguiBloccoSingolo = async (utenteTarget, vuoleBloccare) => {
    if (utenteTarget.email === user.email) return;
    const effettua = async () => {
      try {
        await updateDoc(doc(db, 'users', utenteTarget.id), { bloccato: vuoleBloccare });
        mostraAlert('', vuoleBloccare
          ? t('bloccoSingoloCompletato', lang, utenteTarget.nome || utenteTarget.email)
          : t('sbloccoSingoloCompletato', lang, utenteTarget.nome || utenteTarget.email));
      } catch (e) {
        console.error('Errore durante il blocco/sblocco del singolo utente:', e);
        mostraAlert(t('errore', lang), e.message);
      }
    };
    const titolo = vuoleBloccare ? t('confermaBloccoSingoloTitolo', lang) : t('confermaSbloccoSingoloTitolo', lang);
    const messaggio = vuoleBloccare
      ? t('confermaBloccoSingoloMessaggio', lang, utenteTarget.nome || utenteTarget.email)
      : t('confermaSbloccoSingoloMessaggio', lang, utenteTarget.nome || utenteTarget.email);
    if (Platform.OS === 'web') {
      if (window.confirm(messaggio)) await effettua();
    } else {
      Alert.alert(titolo, messaggio, [
        { text: t('annulla', lang), style: 'cancel' },
        { text: t('conferma', lang), style: 'destructive', onPress: effettua }
      ]);
    }
  };

  const inviaSegnalazioneManutenzione = async () => {
    if (!aulaManutenzioneSelezionata) {
      mostraAlert(t('attenzione', lang), t('selezionaAulaManutenzione', lang));
      return;
    }
    if (!tipoGuastoSelezionato) {
      mostraAlert(t('attenzione', lang), t('selezionaTipoGuasto', lang));
      return;
    }
    if (!descrizioneGuasto.trim()) {
      mostraAlert(t('attenzione', lang), t('descrizioneObbligatoriaMessaggio', lang));
      return;
    }
    try {
      const oraSegnalazione = new Date().toISOString();
      await addDoc(collection(db, 'manutenzione'), {
        aulaNome: aulaManutenzioneSelezionata.nome,
        sezione: aulaManutenzioneSelezionata.sezione,
        tipoGuasto: tipoGuastoSelezionato,
        descrizione: descrizioneGuasto.trim(),
        utenteNome: userName,
        utenteEmail: user.email,
        stato: 'Da risolvere',
        data: dataLocale(),
        tsSegnalazione: oraSegnalazione,
        tsPresaInCarico: null,
        tsRisoluzione: null,
        diario: []
      });

      await registraAttivita(
        TIPI_REGISTRO.CREAZIONE_SEGNALAZIONE,
        `Segnalazione per ${aulaManutenzioneSelezionata.nome} di tipo ${etichettaTipoGuasto(tipoGuastoSelezionato, lang)}`
      );

      const destinatariSegnalazione = utentiLista.filter(u => 
        (puoGestireManutenzione(u.role) || RUOLI_TIPO_SEGRETERIA.includes(u.role)) &&
        u.id !== user.uid
      );
      if (destinatariSegnalazione.length > 0) {
        const titoloIt = t('notificaNuovaSegnalazioneTitolo', 'it', aulaManutenzioneSelezionata.nome);
        const corpoIt = t('notificaNuovaSegnalazioneCorpo', 'it', userName, aulaManutenzioneSelezionata.nome, tipoGuastoSelezionato);
        const titoloAr = t('notificaNuovaSegnalazioneTitolo', 'ar', aulaManutenzioneSelezionata.nome);
        const corpoAr = t('notificaNuovaSegnalazioneCorpo', 'ar', userName, aulaManutenzioneSelezionata.nome, tipoGuastoSelezionato);
        const titolo = `${titoloIt} / ${titoloAr}`;
        const corpo = `${corpoIt}\n${corpoAr}`;
        const extra = { tipo: 'nuova_segnalazione', aulaNome: aulaManutenzioneSelezionata.nome };

        for (const dest of destinatariSegnalazione) {
          await inviaNotificaConPreferenza(
            dest.id,
            CATEGORIE_NOTIFICHE.NUOVA_SEGNALAZIONE,
            titolo,
            corpo,
            extra
          );
        }
      }

      setModalNuovaSegnalazione(false);
      setAulaManutenzioneSelezionata(null);
      setTipoGuastoSelezionato(null);
      setDescrizioneGuasto('');
      mostraAlert('', t('segnalazioneInviata', lang));
    } catch (e) {
      avvisaErrore('Errore', e, lang);
    }
  };

  const cambiaStatoManutenzione = async (id, nuovoStato, segnalazioneCorrente) => {
    const aggiornamento: any = { stato: nuovoStato };
    const ora = new Date().toISOString();
    if (nuovoStato === 'In lavorazione' && !segnalazioneCorrente?.tsPresaInCarico) {
      aggiornamento.tsPresaInCarico = ora;
    }
    if (nuovoStato === 'Risolto') {
      aggiornamento.tsRisoluzione = ora;
    }
    await updateDoc(doc(db, 'manutenzione', id), aggiornamento);
    setSegnalazioneDettaglio((prev) => (prev && prev.id === id) ? { ...prev, ...aggiornamento } : prev);

    let tipoAzione;
    let dettaglioAzione;
    if (nuovoStato === 'In lavorazione') {
      tipoAzione = TIPI_REGISTRO.PRESA_IN_CARICO_SEGNALAZIONE;
      dettaglioAzione = `Segnalazione per ${segnalazioneCorrente.aulaNome} presa in carico da ${userName}`;
    } else if (nuovoStato === 'Risolto') {
      tipoAzione = TIPI_REGISTRO.RISOLUZIONE_SEGNALAZIONE;
      dettaglioAzione = `Segnalazione per ${segnalazioneCorrente.aulaNome} risolta`;
    } else {
      tipoAzione = 'cambio_stato_segnalazione';
      dettaglioAzione = `Segnalazione per ${segnalazioneCorrente.aulaNome} riportata a "Da risolvere"`;
    }
    await registraAttivita(tipoAzione, dettaglioAzione);

    if (nuovoStato === 'In lavorazione' || nuovoStato === 'Risolto') {
      const categoria = nuovoStato === 'In lavorazione' 
        ? CATEGORIE_NOTIFICHE.INIZIO_LAVORO 
        : CATEGORIE_NOTIFICHE.FINE_LAVORO;
      
      const titoloIt = t(nuovoStato === 'In lavorazione' 
        ? 'notificaSegnalazioneInLavorazioneTitolo' 
        : 'notificaSegnalazioneRisoltaTitolo', 'it', segnalazioneCorrente.aulaNome);
      const corpoIt = t(nuovoStato === 'In lavorazione' 
        ? 'notificaSegnalazioneInLavorazioneCorpo' 
        : 'notificaSegnalazioneRisoltaCorpo', 'it', segnalazioneCorrente.aulaNome);
      const titoloAr = t(nuovoStato === 'In lavorazione' 
        ? 'notificaSegnalazioneInLavorazioneTitolo' 
        : 'notificaSegnalazioneRisoltaTitolo', 'ar', segnalazioneCorrente.aulaNome);
      const corpoAr = t(nuovoStato === 'In lavorazione' 
        ? 'notificaSegnalazioneInLavorazioneCorpo' 
        : 'notificaSegnalazioneRisoltaCorpo', 'ar', segnalazioneCorrente.aulaNome);
      const titolo = `${titoloIt} / ${titoloAr}`;
      const corpo = `${corpoIt}\n${corpoAr}`;
      const extra = { 
        tipo: nuovoStato === 'In lavorazione' ? 'segnalazione_in_lavorazione' : 'segnalazione_risolta',
        segnalazioneId: id,
        aulaNome: segnalazioneCorrente.aulaNome
      };

      const destinatariLavoro = utentiLista.filter(u => 
        (puoGestireManutenzione(u.role) || RUOLI_TIPO_SEGRETERIA.includes(u.role)) &&
        u.id !== user.uid &&
        u.email !== segnalazioneCorrente.utenteEmail
      );

      for (const dest of destinatariLavoro) {
        await inviaNotificaConPreferenza(
          dest.id,
          categoria,
          titolo,
          corpo,
          extra
        );
      }
    }

  };

  const eliminaManutenzione = async (id) => {
    const esegui = async () => {
      await deleteDoc(doc(db, 'manutenzione', id));
      setSegnalazioneDettaglio((prev) => (prev && prev.id === id) ? null : prev);
    };
    if (Platform.OS === 'web') {
      if (window.confirm(t('sicuroDiCancellare', lang))) await esegui();
    } else {
      Alert.alert(t('conferma', lang), t('sicuroDiCancellare', lang), [{ text: t('annulla', lang) }, { text: t('cancella', lang), onPress: esegui }]);
    }
  };

  const aggiungiVoceDiario = async (id) => {
    if (!nuovaVoceDiario.trim()) return;
    const voce = { testo: nuovaVoceDiario.trim(), autore: userName, timestamp: new Date().toISOString() };
    try {
      await updateDoc(doc(db, 'manutenzione', id), { diario: arrayUnion(voce) });
      setNuovaVoceDiario('');
      setSegnalazioneDettaglio((prev) => (prev && prev.id === id) ? { ...prev, diario: [...(prev.diario || []), voce] } : prev);
    } catch (e) {
      avvisaErrore('Errore diario', e, lang);
    }
  };

  const eliminaArchivioManutenzione = async () => {
    const chiave = archivioManutenzioneModalita === 'mensile' ? archivioManutenzioneMeseSelezionato : archivioManutenzioneAnnoSelezionato;
    // Le risolte contano per la data di risoluzione; quelle non risolte (solo se la casella è spuntata)
    // per la data della segnalazione.
    const daEliminare = manutenzioneLista.filter((s) => {
      const risolta = s.stato === 'Risolto';
      if (!risolta && !archivioManutenzioneIncludiNonRisolte) return false;
      const riferimento = risolta ? (s.tsRisoluzione || s.data || '') : (s.tsSegnalazione || s.data || '');
      return riferimento.startsWith(chiave);
    });
    const nonRisolte = daEliminare.filter((s) => s.stato !== 'Risolto').length;

    const effettuaEliminazione = async () => {
      try {
        await eliminaDocumenti('manutenzione', daEliminare.map((s) => s.id));
        setSegnalazioneDettaglio((prev) => (prev && daEliminare.some((s) => s.id === prev.id)) ? null : prev);
        setArchivioManutenzioneIncludiNonRisolte(false);
        mostraAlert('', t('archivioManutenzioneEliminato', lang, daEliminare.length));
      } catch (e) {
        console.error('Errore eliminazione archivio manutenzione:', e);
        mostraAlert(t('errore', lang), e.message);
      }
    };

    if (daEliminare.length === 0) {
      mostraAlert('', t('archivioManutenzioneEliminato', lang, 0));
      return;
    }
    const messaggioConferma = nonRisolte > 0
      ? t('confermaEliminaArchivioManutenzioneNonRisolte', lang, daEliminare.length, nonRisolte)
      : t('confermaEliminaArchivioManutenzione', lang, daEliminare.length);
    if (Platform.OS === 'web') {
      if (window.confirm(messaggioConferma)) await effettuaEliminazione();
    } else {
      Alert.alert(t('confermaResetTitolo', lang), messaggioConferma, [
        { text: t('annulla', lang), style: 'cancel' },
        { text: t('conferma', lang), style: 'destructive', onPress: effettuaEliminazione }
      ]);
    }
  };

  const scriviECondividiExcel = async (nomeFile, righe) => {
    const wb = XLSX.utils.book_new();
    const ws = XLSX.utils.json_to_sheet(righe);
    XLSX.utils.book_append_sheet(wb, ws, 'Dati');

    if (Platform.OS === 'web') {
      const wbout = XLSX.write(wb, { bookType: 'xlsx', type: 'array' });
      const blob = new Blob([wbout], { type: 'application/octet-stream' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = nomeFile;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
      return;
    }

    const base64 = XLSX.write(wb, { bookType: 'xlsx', type: 'base64' });
    const uri = FileSystem.cacheDirectory + nomeFile;
    await FileSystem.writeAsStringAsync(uri, base64, { encoding: FileSystem.EncodingType.Base64 });
    const disponibile = await Sharing.isAvailableAsync();
    if (disponibile) {
      await Sharing.shareAsync(uri, {
        mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        dialogTitle: nomeFile
      });
    } else {
      mostraAlert('', t('esportazioneNonDisponibile', lang));
    }
  };

  const esportaPrenotazioniExcel = async () => {
    const chiave = resetModalita === 'mensile' ? resetMeseSelezionato : resetAnnoSelezionato;
    setEsportazioneInCorso(true);
    try {
      const daEsportare = await leggiPrenotazioniPeriodo(chiave);
      if (daEsportare.length === 0) {
        mostraAlert('', t('nessunDatoDaEsportare', lang));
        return;
      }
      const righe = daEsportare
        .slice()
        .sort((a, b) => (a.data || '').localeCompare(b.data || ''))
        .map((p) => {
          const etichettaStato = p.stato === 'In attesa' ? t('inAttesa', lang)
            : p.stato === 'Approvata' ? t('approvata', lang)
            : p.stato === 'Rifiutata' ? t('rifiutata', lang)
            : (p.stato || '');
          return {
            [t('aula', lang)]: p.aulaNome || '',
            Sezione: risolviNomeSezione(p.sezione, lang) || '',
            [t('data', lang)]: p.data || '',
            [t('colFasceOrarie', lang)]: (p.fasce || []).join(', '),
            [t('motivo', lang)]: p.motivo || '',
            [t('classe', lang)]: p.classe || '',
            [t('insegnanteRiferimento', lang)]: p.insegnanteRiferimento || '',
            [t('partecipanti', lang)]: (p.partecipanti || []).join(', '),
            [t('colRichiestoDa', lang)]: p.utenteNome || '',
            [t('email', lang)]: p.utenteEmail || '',
            [t('stato', lang)]: etichettaStato,
            [t('colSpeciale', lang)]: p.richiedeAutorizzazioneSpeciale ? 'SI' : 'NO',
            [t('colRipetizione', lang)]: p.gruppoRipetizione ? 'SI' : 'NO'
          };
        });

      const nomeFile = `prenotazioni_${chiave.replace(/[^0-9A-Za-z_-]/g, '')}.xlsx`;
      await scriviECondividiExcel(nomeFile, righe);
      mostraAlert('', t('esportazioneCompletata', lang, daEsportare.length));
    } catch (e) {
      console.error('Errore esportazione prenotazioni:', e);
      mostraAlert(t('errore', lang), t('erroreEsportazione', lang));
    } finally {
      setEsportazioneInCorso(false);
    }
  };

  const esportaManutenzioneExcel = async () => {
    const chiave = archivioManutenzioneModalita === 'mensile' ? archivioManutenzioneMeseSelezionato : archivioManutenzioneAnnoSelezionato;
    const daEsportare = manutenzioneLista.filter((s) => {
      const riferimento = s.tsRisoluzione || s.data || '';
      return riferimento.startsWith(chiave);
    });

    if (daEsportare.length === 0) {
      mostraAlert('', t('nessunDatoDaEsportare', lang));
      return;
    }

    setEsportazioneInCorso(true);
    try {
      const righe = daEsportare
        .slice()
        .sort((a, b) => (a.data || '').localeCompare(b.data || ''))
        .map((s) => {
          const diarioTesto = (s.diario || [])
            .map((v) => `${v.autore} (${formattaDataOra(v.timestamp, lang)}): ${v.testo}`)
            .join(' | ');
          return {
            [t('aula', lang)]: s.aulaNome || '',
            Sezione: risolviNomeSezione(s.sezione, lang) || '',
            [t('colTipoGuasto', lang)]: etichettaTipoGuasto(s.tipoGuasto, lang),
            [t('colDescrizioneGuasto', lang)]: s.descrizione || '',
            [t('colSegnalatoDa', lang)]: s.utenteNome || '',
            [t('email', lang)]: s.utenteEmail || '',
            [t('stato', lang)]: s.stato || '',
            [t('colDataSegnalazione', lang)]: formattaDataOra(s.tsSegnalazione, lang) || s.data || '',
            [t('colDataPresaInCarico', lang)]: s.tsPresaInCarico ? formattaDataOra(s.tsPresaInCarico, lang) : t('nonAncora', lang),
            [t('colDataRisoluzione', lang)]: s.tsRisoluzione ? formattaDataOra(s.tsRisoluzione, lang) : t('nonAncora', lang),
            [t('diarioLavoro', lang)]: diarioTesto
          };
        });

      const nomeFile = `manutenzione_${chiave.replace(/[^0-9A-Za-z_-]/g, '')}.xlsx`;
      await scriviECondividiExcel(nomeFile, righe);
      mostraAlert('', t('esportazioneCompletata', lang, daEsportare.length));
    } catch (e) {
      console.error('Errore esportazione manutenzione:', e);
      mostraAlert(t('errore', lang), t('erroreEsportazione', lang));
    } finally {
      setEsportazioneInCorso(false);
    }
  };

  const esportaUtentiExcel = async () => {
    if (utentiLista.length === 0) {
      mostraAlert('', t('nessunDatoDaEsportare', lang));
      return;
    }

    setEsportazioneInCorso(true);
    try {
      const righe = utentiLista
        .slice()
        .sort((a, b) => (a.nome || '').localeCompare(b.nome || ''))
        .map((u) => ({
          [t('nome', lang)]: u.nome || '',
          [t('email', lang)]: u.email || '',
          [t('ruolo', lang)]: etichettaRuolo(u.role, lang),
          [t('classe', lang)]: u.classe || '—',
          [t('eta', lang)]: u.dataNascita ? calcolaEta(u.dataNascita) : '—',
          [t('stato', lang)]: u.primoAccessoEffettuato === false ? t('invitoInAttesa', lang) : t('emailVerificata', lang)
        }));

      const nomeFile = `utenti_${new Date().toISOString().slice(0, 10)}.xlsx`;
      await scriviECondividiExcel(nomeFile, righe);
      mostraAlert('', t('esportazioneCompletata', lang, righe.length));
    } catch (e) {
      console.error('Errore esportazione utenti:', e);
      mostraAlert(t('errore', lang), t('erroreEsportazione', lang));
    } finally {
      setEsportazioneInCorso(false);
    }
  };
  const salvaModificaProfilo = async () => {
    if (!utenteProfiloModifica) return;
    try {
      // Anno scolastico e classe si applicano solo se il Ruolo dell'utente è "Studente":
      // il Ruolo è l'unica fonte di verità, non è più modificabile da questo modale.
      const eStudente = utenteProfiloModifica.role === 'studente';
      const aggiornamenti = {
        nome: profiloModificaDati.nome || utenteProfiloModifica.nome,
        annoScolastico: eStudente ? profiloModificaDati.annoScolastico : null,
        classe: eStudente ? profiloModificaDati.classe : null,
        dataNascita: profiloModificaDati.dataNascita || null,
        dataScadenza: profiloModificaDati.dataScadenza || null
      };
      await updateDoc(doc(db, 'users', utenteProfiloModifica.id), aggiornamenti);
      setUtenteProfiloModifica(null);
      mostraAlert('', t('profiloAggiornato', lang) || 'Profilo aggiornato con successo.');
    } catch (e) {
      console.error('Errore salvataggio profilo:', e);
      mostraAlert(t('errore', lang), e.message);
    }
  };
  // ---- Voci della Home: chi le vede ----
  // Ordine di decisione: 1) eccezione sul singolo utente (permessi speciali, chiave vedeSezione_<id>);
  // 2) chi gestisce quella voce la vede sempre; 3) regola del ruolo (Impostazioni → Aule); 4) visibile.
  const chiaveVisibilitaSezione = (sez: any) => `vedeSezione_${sez.id}`;
  const visibilitaSezioneDaRuolo = (role: string, sez: any) => {
    if ((role === 'studente' || role === 'utente') && sez.nascostaStudenti === true) return false;
    if (role === 'insegnante' && sez.nascostaInsegnanti === true) return false;
    return true;
  };
  const gestisceSezioneDaRuolo = (role: string, sez: any) =>
    sez.speciale === 'aulaStudio' ? puoGestireAulaStudio(role) : puoGestireAule(role) || puoApprovarePrenotazioni(role);
  const visibilitaSezioneDefaultRuolo = (role: string, sez: any) => gestisceSezioneDaRuolo(role, sez) || visibilitaSezioneDaRuolo(role, sez);

  // Valori "di base" di un ruolo per la schermata Permessi speciali, letti dalla tabella dei permessi
  // (così un permesso nuovo aggiunto alla tabella non viene più letto/salvato male).
  const permessiBaseDiRuolo = (role: string) => {
    const base: Record<string, boolean> = {};
    RIGHE_TABELLA_PERMESSI.forEach((riga) => {
      base[riga.permessoKey] = !!riga.defaultFn(role);
    });
    sezioniLista.forEach((sez) => {
      base[chiaveVisibilitaSezione(sez)] = visibilitaSezioneDefaultRuolo(role, sez);
    });
    return base;
  };

  const togglePermesso = (key) => {
    setPermessiModifica(prev => ({
      ...prev,
      [key]: !prev[key]
    }));
  };

  const salvaPermessiUtente = async () => {
    if (!utentePermessiTarget) {
      mostraAlert(t('attenzione', lang), 'Nessun utente selezionato.');
      return;
    }
    
    try {
      // Valori di default in base al ruolo
      const defaults = permessiBaseDiRuolo(utentePermessiTarget.role);

      const overrides = {};
      Object.keys(permessiModifica).forEach(key => {
        if (permessiModifica[key] !== defaults[key]) {
          overrides[key] = permessiModifica[key];
        }
      });

      if (Object.keys(overrides).length === 0) {
        await updateDoc(doc(db, 'users', utentePermessiTarget.id), {
          permessiSovrascritti: null
        });
      } else {
        await updateDoc(doc(db, 'users', utentePermessiTarget.id), {
          permessiSovrascritti: overrides
        });
      }

      await registraAttivita(
        'modifica_permessi_utente',
        `Permessi di ${utentePermessiTarget.nome} aggiornati`
      );

      setUtentePermessiTarget(null);
      mostraAlert('', lang === 'ar' ? 'تم تحديث الصلاحيات بنجاح.' : 'Permessi aggiornati con successo.');
    } catch (e) {
      console.error('Errore salvataggio permessi:', e);
      mostraAlert(t('errore', lang), e.message);
    }
  };
// ================================================================
// PARTE 4 – RENDERING PRINCIPALE (UI COMPLETA)
// ================================================================

  // ==============================================================
  // CALCOLI PER LA UI
  // ==============================================================

  const maxCalendarDate = new Date();
  maxCalendarDate.setMonth(maxCalendarDate.getMonth() + MESI_MASSIMI_PRENOTAZIONE);
  const maxCalendarDateRipetizione = new Date();
  maxCalendarDateRipetizione.setMonth(maxCalendarDateRipetizione.getMonth() + MESI_MASSIMI_RIPETIZIONE);
  const limiteNormaleStr = dataLocale(maxCalendarDate);

  const isGestore = userRole === 'gestore';
  const isManutentore = userRole === 'manutentore';

  // PERMESSI CON SOVRASCRITTURE
  const haPermesso = (utente, permessoKey, defaultValueFn) => {
    if (!utente) return false;
    if (utente.permessiSovrascritti && utente.permessiSovrascritti[permessoKey] !== undefined) {
      return utente.permessiSovrascritti[permessoKey];
    }
    return defaultValueFn(utente.role);
  };

  const currentUserData = utentiLista.find(u => u.id === user?.uid) || { 
    role: userRole, 
    permessiSovrascritti: {} 
  };

  const canGestireUtenti = haPermesso(currentUserData, 'puoGestireUtenti', puoGestireUtenti);
  const canGestireDominiEmail = haPermesso(currentUserData, 'puoGestireDominiEmail', puoGestireDominiEmail);
  const canApprovarePrenotazioni = haPermesso(currentUserData, 'puoApprovarePrenotazioni', puoApprovarePrenotazioni);

  // ---- APPROVAZIONI PER REPARTO (le regole sono in src/utils/regole-approvazione.ts) ----
  const contestoApprovazione = ({ aulaId, sezione, fasce }: { aulaId?: string; sezione?: string; fasce?: string[] }) => {
    const aulaDi = auleTutte.find((a) => a.id === aulaId);
    return {
      sezione: chiaveDaNomeSezione(aulaDi?.sezione || sezione, sezioniLista),
      anno: aulaDi?.anno ?? null,
      oraInizio: oraInizioDaFasce(fasce),
      passaATevt: aulaPassaATevtDopoLimite(aulaDi),
    };
  };
  const puoApprovareUtenteQuesta = (utente, ctx) => {
    if (!haPermesso(utente, 'puoApprovarePrenotazioni', puoApprovarePrenotazioni)) return false;
    if (RUOLI_CON_AMBITO_APPROVAZIONE.includes(utente.role)) return puoApprovareRuolo(utente.role, ctx);
    return true; // ruolo fuori dalle regole ma con il permesso concesso a mano: come prima
  };
  const puoApprovareQuesta = (p) =>
    puoApprovareUtenteQuesta(currentUserData, contestoApprovazione({ aulaId: p.aulaId, sezione: p.sezione, fasce: p.fasce }));
  // Ognuno vede e gestisce in "Gestione" solo le prenotazioni del proprio reparto.
  const prenotazioniGestibili = prenotazioni.filter(puoApprovareQuesta);
  const canGestireAule = haPermesso(currentUserData, 'puoGestireAule', puoGestireAule);
  const canGestireManutenzione = haPermesso(currentUserData, 'puoGestireManutenzione', puoGestireManutenzione);
  const canEsportareUtentiPrenotazioni = haPermesso(currentUserData, 'puoEsportareUtentiPrenotazioni', puoEsportareUtentiPrenotazioni);
  const canEsportarePrenotazioniSegnalazioni = haPermesso(currentUserData, 'puoEsportarePrenotazioniSegnalazioni', puoEsportarePrenotazioniSegnalazioni);
  const canResettareDati = haPermesso(currentUserData, 'puoResettareDati', puoResettareDati);
  const canVedereRegistroAttivita = haPermesso(currentUserData, 'puoVedereRegistroAttivita', puoVedereRegistroAttivita);
  const canVedereProfili = haPermesso(currentUserData, 'puoVedereProfili', puoVedereProfili);
  const canModificareProfili = haPermesso(currentUserData, 'puoModificareProfili', puoModificareProfili);
  const canGestireClassi = haPermesso(currentUserData, 'puoGestireClassi', puoGestireClassi);
  const canCreareRuoliPersonalizzati = haPermesso(currentUserData, 'puoCreareRuoliPersonalizzati', puoCreareRuoliPersonalizzati);
  const canAssegnarePermessiRuoliPersonalizzati = haPermesso(currentUserData, 'puoAssegnarePermessiRuoliPersonalizzati', puoAssegnarePermessiRuoliPersonalizzati);
  const canGestireAulaStudio = haPermesso(currentUserData, 'puoGestireAulaStudio', puoGestireAulaStudio);

  const puoVedereSezione = (utente: any, sez: any) => {
    if (!utente || !sez) return false;
    const eccezione = utente.permessiSovrascritti?.[chiaveVisibilitaSezione(sez)];
    if (eccezione !== undefined && eccezione !== null) return eccezione === true;
    const gestisce =
      sez.speciale === 'aulaStudio'
        ? haPermesso(utente, 'puoGestireAulaStudio', puoGestireAulaStudio)
        : haPermesso(utente, 'puoGestireAule', puoGestireAule) || haPermesso(utente, 'puoApprovarePrenotazioni', puoApprovarePrenotazioni);
    return gestisce || visibilitaSezioneDaRuolo(utente.role, sez);
  };
  const sezioneAulaStudioHome = sezioniLista.find((x) => x.speciale === 'aulaStudio');
  const vedeAulaStudio = !sezioneAulaStudioHome || puoVedereSezione(currentUserData, sezioneAulaStudioHome);
  const sezioneSelezionataDoc = sezioniLista.find((x) => x.nome === sezioneSelezionata);
  const vedeSezioneSelezionata = !sezioneSelezionataDoc || puoVedereSezione(currentUserData, sezioneSelezionataDoc);
  const canConfermareInsegnanti = haPermesso(currentUserData, 'puoConfermareInsegnanti', puoConfermareInsegnanti);
  const richiesteInsegnanteInAttesa = utentiLista.filter((u) => u.richiestaInsegnante === 'in attesa' && ['utente', 'studente'].includes(u.role || 'utente'));
  const canGestireManuali = haPermesso(currentUserData, 'puoGestireManuali', puoGestireManuali) && Platform.OS === 'web';
  const canVedereManualiAmministrativi = haPermesso(currentUserData, 'puoVedereManualiAmministrativi', puoVedereManualiAmministrativi);
  // Controlla, alla prima apertura della schermata Impostazioni → Manuali, se esiste già
  // un file caricato per ciascuna lingua (per mostrare data ultimo aggiornamento o "nessun file").
  useEffect(() => {
    if (impostazioniVista !== 'manuali' || !canGestireManuali) return;
    ['it', 'ar'].forEach((linguaManuale) => {
      if (manualiMeta[linguaManuale] !== undefined) return;
      getDoc(doc(db, 'manuali', linguaManuale))
        .then((snap) => setManualiMeta((m) => ({ ...m, [linguaManuale]: snap.exists() ? snap.data() : false })))
        .catch(() => setManualiMeta((m) => ({ ...m, [linguaManuale]: false })));
    });
  }, [impostazioniVista, canGestireManuali]);
  // Se l'utente entra in Impostazioni → Esporta ma può esportare solo l'Aula Studio (es. segreteria
  // senza gli altri permessi di export), sposta automaticamente la scheda selezionata su "Aula Studio".
  useEffect(() => {
    if (impostazioniVista !== 'esporta') return;
    const puoEsportarePrenotazioniOUtenti = canEsportareUtentiPrenotazioni || canEsportarePrenotazioniSegnalazioni;
    if (esportaTipoSelezionato !== 'aulaStudio' && !puoEsportarePrenotazioniOUtenti && canGestireAulaStudio) {
      setEsportaTipoSelezionato('aulaStudio');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [impostazioniVista, canEsportareUtentiPrenotazioni, canEsportarePrenotazioniSegnalazioni, canGestireAulaStudio]);
  // Profilo Aula Studio dello studente loggato (tipo scuola, classe, numero di registro, nome/cognome),
  // compilato una sola volta dal wizard di primo accesso e riusato per tutte le prenotazioni.
  const profiloAulaStudio = currentUserData?.aulaStudioProfiloCompletato
    ? {
        tipoScuola: currentUserData.aulaStudioTipoScuola,
        classe: currentUserData.aulaStudioClasse,
        numeroRegistro: currentUserData.aulaStudioNumeroRegistro,
        nomeStudente: currentUserData.aulaStudioNomeStudente,
        cognomeStudente: currentUserData.aulaStudioCognomeStudente,
      }
    : null;

  // Utenti che possono gestire l'Aula Studio (rispettando eventuali override permessi), usato per
  // notificare le nuove richieste di turno degli insegnanti.
  const gestoriAulaStudio = useMemo(
    () =>
      utentiLista
        .filter((u) => haPermesso(u, 'puoGestireAulaStudio', puoGestireAulaStudio))
        .map((u) => ({ uid: u.id, nome: u.nome, role: u.role })),
    [utentiLista]
  );

  // Insegnanti, usati dal responsabile Aula Studio per assegnare direttamente un turno.
  const insegnantiAulaStudio = useMemo(
    () =>
      utentiLista
        .filter((u) => u.role === 'insegnante')
        .map((u) => ({ uid: u.id, nome: u.nome, email: u.email || null })),
    [utentiLista]
  );

  // Filtri profili per la sezione "Profili" (spostato qui: gli Hook non possono essere
  // chiamati condizionalmente né dentro funzioni annidate nel JSX)
  const utentiProfiliFiltrati = useMemo(() => {
    if (!canVedereProfili) return [];
    return utentiLista.filter(u => {
      const matchRicerca = u.nome?.toLowerCase().includes(filtriProfili.ricerca.toLowerCase()) ||
                           u.email?.toLowerCase().includes(filtriProfili.ricerca.toLowerCase());
      const matchRuolo = filtriProfili.ruolo === 'tutti' || u.role === filtriProfili.ruolo;
      const matchClasse = filtriProfili.classe === 'tutte' || u.classe === filtriProfili.classe;
      const matchAnno = filtriProfili.annoScolastico === 'tutti' || u.annoScolastico === filtriProfili.annoScolastico;
      return matchRicerca && matchRuolo && matchClasse && matchAnno;
    });
  }, [utentiLista, filtriProfili, canVedereProfili]);

  const oggiStr = dataLocale();

  const AccessoNegato = () => (
    <View style={styles.bodyContent}>
      <Text style={styles.blockedText}>{t('accessoRiservato', lang)}</Text>
    </View>
  );

  // ==============================================================
  // RENDER CONDIZIONALE (INIZIALIZZAZIONE, BLOCO, LOGIN, VERIFICA, PROFILO)
  // ==============================================================

  // 1. Inizializzazione
  if (initializing) {
    return (
      <SafeAreaView style={[styles.container, { alignItems: 'center', justifyContent: 'center' }]}>
        <StatusBar barStyle={isDarkMode ? 'light-content' : 'dark-content'} />
        <ActivityIndicator size="large" color={colors.primary} />
      </SafeAreaView>
    );
  }

  // 2. Blocco impronta
  if (user && !emailNonVerificata && appBloccata && !profiloDaCompletare) {
    return (
      <SafeAreaView style={[styles.container, { alignItems: 'center', justifyContent: 'center', paddingHorizontal: 32 }]}>
        <StatusBar barStyle={isDarkMode ? 'light-content' : 'dark-content'} />
        <AppLogo style={{ width: 150, height: 52, alignSelf: 'center', marginBottom: 20 }} />
        <Text style={[styles.verifyText, { marginBottom: 24 }]}>{t('sbloccoImprontaSchermataTesto', lang)}</Text>
        <TouchableOpacity accessibilityRole="button" style={styles.primaryButton} onPress={sbloccaConImpronta}>
          <Text style={styles.buttonText}>👆 {t('sbloccoImprontaSchermataPulsante', lang)}</Text>
        </TouchableOpacity>
      </SafeAreaView>
    );
  }

  // 3. Schermata di login
  if (!user) {
    return (
      <SafeAreaView style={[styles.container, isRTL && { direction: 'rtl' }]}>
        <StatusBar barStyle={Platform.OS === 'android' ? (isDarkMode ? 'light-content' : 'dark-content') : 'light-content'} />
        <BarraAggiornamentiApp db={db} lang={lang as any} colors={colors as any} />
        <ImageBackground
          source={Platform.OS === 'web' ? SFONDO_LOGIN : undefined}
          resizeMode="cover"
          style={styles.authBackground}
          imageStyle={{ width: '100%', height: '100%' }}
        >
          {Platform.OS === 'web' && <View style={styles.authOverlay} />}
          {Platform.OS === 'android' && (
            <View style={styles.authWatermarkWrap} pointerEvents="none">
              <Image source={SFONDO_LOGIN_MOBILE} style={styles.authWatermarkFixed} resizeMode="contain" />
            </View>
          )}
          <View style={styles.authTopBar}>
            <TouchableOpacity accessibilityRole="button"
              style={styles.langBtnHeader}
              onPress={() => setLang(lang === 'it' ? 'ar' : 'it')}
              hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
            >
              <Text style={styles.langTextHeader}>{lang === 'it' ? 'العربية' : 'Italiano'}</Text>
            </TouchableOpacity>
          </View>
          <KeyboardAvoidingView
            style={styles.authBox}
            behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
            keyboardVerticalOffset={Platform.OS === 'ios' ? 0 : 24}
          >
            <ScrollView
              style={{ flex: 1 }}
              contentContainerStyle={styles.authCenter}
              keyboardShouldPersistTaps="handled"
              showsVerticalScrollIndicator={false}
            >
              <View style={styles.authPannello}>
              {Platform.OS !== 'android' && (
                <AppLogo style={Platform.OS === 'web' ? { width: 300, height: 104, alignSelf: 'center' } : { width: '82%', maxWidth: 300, aspectRatio: 300 / 104, alignSelf: 'center' }} />
              )}
              <Text style={[styles.appName, Platform.OS === 'android' && { marginTop: 4 }]}>{t('appName', lang)}</Text>
              {/* Solo sul sito: APK per Android e istruzioni per iPhone */}
              <RiquadroInstallaApp lang={lang as any} colors={colors as any} apkUrl={APK_DOWNLOAD_URL} />
              {blockedMessage ? <Text style={styles.blockedText}>{blockedMessage}</Text> : null}
              {isRegistering && <TextInput accessibilityLabel={t('nomeCognome', lang)} style={styles.input} placeholder={t('nomeCognome', lang)} placeholderTextColor={colors.placeholder} value={nome} onChangeText={setNome} />}
              <TextInput accessibilityLabel={t('email', lang)} style={styles.input} placeholder={t('email', lang)} placeholderTextColor={colors.placeholder} keyboardType="email-address" autoCapitalize="none" autoComplete="email" value={email} onChangeText={setEmail} />
              <View style={styles.passwordFieldRow}>
                <TextInput accessibilityLabel={t('password', lang)}
                  style={[styles.input, styles.passwordInput]}
                  placeholder={t('password', lang)}
                  placeholderTextColor={colors.placeholder}
                  secureTextEntry={!mostraPassword}
                  autoComplete={isRegistering ? 'new-password' : 'current-password'}
                  onSubmitEditing={handleAuth}
                  value={password}
                  onChangeText={setPassword}
                />
                <TouchableOpacity accessibilityRole="button"
                  style={styles.passwordToggleBtn}
                  accessibilityLabel={lang === 'ar' ? (mostraPassword ? 'إخفاء كلمة المرور' : 'إظهار كلمة المرور') : (mostraPassword ? 'Nascondi password' : 'Mostra password')}
                  onPress={() => setMostraPassword(!mostraPassword)}
                  hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                >
                  <Ionicons name={mostraPassword ? 'eye-off-outline' : 'eye-outline'} size={20} color={colors.textMuted} />
                </TouchableOpacity>
              </View>
              {!isRegistering && (
                <TouchableOpacity accessibilityRole="button" onPress={handlePasswordReset} style={{ alignSelf: isRTL ? 'flex-start' : 'flex-end', marginBottom: 6, marginTop: -8, minHeight: 40, justifyContent: 'center' }}>
                  <Text style={styles.forgotPasswordText}>{t('passwordDimenticata', lang)}</Text>
                </TouchableOpacity>
              )}
              <TouchableOpacity accessibilityRole="button" style={styles.primaryButton} onPress={handleAuth} disabled={loading}>
                {loading ? <ActivityIndicator color={colors.primaryText} /> : <Text style={styles.buttonText}>{isRegistering ? t('registrati', lang) : t('accedi', lang)}</Text>}
              </TouchableOpacity>
              <TouchableOpacity accessibilityRole="button" onPress={() => setIsRegistering(!isRegistering)}>
                <Text style={[styles.switchAuthText, { color: colors.textSub }]}>{isRegistering ? t('haiAccountAccedi', lang) : t('registrati', lang)}</Text>
              </TouchableOpacity>
              </View>
            </ScrollView>
          </KeyboardAvoidingView>
        </ImageBackground>
      </SafeAreaView>
    );
  }

  // 4. Verifica email
  if (user && emailNonVerificata) {
    return (
      <SafeAreaView style={[styles.container, isRTL && { direction: 'rtl' }]}>
        <StatusBar barStyle={isDarkMode ? "light-content" : "dark-content"} />
        <BarraAggiornamentiApp db={db} lang={lang as any} colors={colors as any} />
        <View style={styles.authBox}>
          <View style={styles.authTopBar}>
            <TouchableOpacity accessibilityRole="button" style={styles.langBtnHeader} onPress={cambiaTema}>
              <Text style={styles.langTextHeader}>{isDarkMode ? '☀️' : '🌙'}</Text>
            </TouchableOpacity>
            <TouchableOpacity accessibilityRole="button" style={styles.langBtnHeader} onPress={() => setLang(lang === 'it' ? 'ar' : 'it')}>
              <Text style={styles.langTextHeader}>{lang === 'it' ? 'العربية' : 'Italiano'}</Text>
            </TouchableOpacity>
          </View>
          <View style={styles.authCenter}>
            <AppLogo style={Platform.OS === 'web' ? { width: 260, height: 90, alignSelf: 'center' } : { width: '75%', maxWidth: 260, aspectRatio: 260 / 90, alignSelf: 'center' }} />
            <Text style={styles.appName}>{t('appName', lang)}</Text>
            <Text style={styles.verifyTitle}>{t('verifEmailTitle', lang)}</Text>
            <Text style={styles.verifyText}>
              {t('verifEmailText', lang, user.email)}
            </Text>
            <TouchableOpacity accessibilityRole="button" style={styles.primaryButton} onPress={controllaEmailVerificata}>
              <Text style={styles.buttonText}>{t('hoVerificato', lang)}</Text>
            </TouchableOpacity>
            <TouchableOpacity accessibilityRole="button" onPress={reinviaEmailVerifica}>
              <Text style={styles.switchAuthText}>{t('nonRicevutoEmail', lang)}</Text>
            </TouchableOpacity>
            <TouchableOpacity accessibilityRole="button" onPress={handleLogout}>
              <Text style={styles.switchAuthText}>{t('esci', lang)}</Text>
            </TouchableOpacity>
          </View>
        </View>
      </SafeAreaView>
    );
  }

  // 5. Schermata "Completa profilo" (dopo verifica email, prima dell'app)
  if (user && !emailNonVerificata && (profiloDaCompletare || necessitaDatiAulaStudio)) {
    // MODIFICATO: due varianti della stessa schermata.
    // - profiloDaCompletare (nuovo account): tipo utente + (se studente) anno/classe/dati Aula Studio + data nascita.
    // - solo necessitaDatiAulaStudio (studente già registrato prima di questa funzione): SOLO i 3 campi Aula Studio, una tantum.
    const soloDatiAulaStudio = !profiloDaCompletare && necessitaDatiAulaStudio;
    const classiFiltratePerTipoScuola = classiLista.filter((c) => c.tipo === aulaStudioTipoScuolaScelto);
    return (
      <SafeAreaView style={[styles.container, isRTL && { direction: 'rtl' }]}>
        <StatusBar barStyle={isDarkMode ? "light-content" : "dark-content"} />
        <BarraAggiornamentiApp db={db} lang={lang as any} colors={colors as any} />
        <View style={styles.authBox}>
          <View style={styles.authTopBar}>
            <TouchableOpacity accessibilityRole="button" style={styles.langBtnHeader} onPress={cambiaTema}>
              <Text style={styles.langTextHeader}>{isDarkMode ? '☀️' : '🌙'}</Text>
            </TouchableOpacity>
            <TouchableOpacity accessibilityRole="button" style={styles.langBtnHeader} onPress={() => setLang(lang === 'it' ? 'ar' : 'it')}>
              <Text style={styles.langTextHeader}>{lang === 'it' ? 'العربية' : 'Italiano'}</Text>
            </TouchableOpacity>
          </View>
          <KeyboardAvoidingView
            style={{ flex: 1 }}
            behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
            keyboardVerticalOffset={Platform.OS === 'ios' ? 0 : 80}
          >
          <ScrollView
            // MODIFICATO: senza uno "style" con flex/flexShrink esplicito, una
            // ScrollView non si restringe al proprio genitore (di default in
            // RN mantiene la dimensione del contenuto) — con molti campi
            // insieme (Studente + Aula Studio + Data di nascita) il contenuto
            // superava l'altezza dello schermo su telefoni Android più piccoli
            // e lo scroll non funzionava: il pulsante "Conferma" restava
            // irraggiungibile, tagliato fuori dal bordo dello schermo.
            style={{ flex: 1 }}
            contentContainerStyle={[
              styles.authCenter,
              {
                paddingTop: 20,
                paddingBottom: Platform.OS === 'android' ? 40 + insets.bottom : 90,
                justifyContent: 'flex-start',
              },
            ]}
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
          >
            <AppLogo style={Platform.OS === 'web' ? { width: 200, height: 70, alignSelf: 'center' } : { width: '65%', maxWidth: 200, aspectRatio: 200 / 70, alignSelf: 'center' }} />
            <Text style={[styles.appName, { marginBottom: 8 }]}>{soloDatiAulaStudio ? t('aulaStudioRegistrazioneTitolo', lang) : t('completaProfilo', lang)}</Text>
            <Text style={[styles.infoText, { marginBottom: 16 }]}>{soloDatiAulaStudio ? t('aulaStudioRegistrazioneSottotitolo', lang) : t('scegliTipo', lang)}</Text>

            {!soloDatiAulaStudio && (
              <View style={{ flexDirection: 'row', gap: 12, marginBottom: 16, flexWrap: 'wrap' }}>
                <TouchableOpacity accessibilityRole="button"
                  style={[styles.fasciaChip, tipoUtenteScelto === 'studente' && styles.fasciaSelected]}
                  onPress={() => { setTipoUtenteScelto('studente'); setAnnoScolasticoScelto(annoScolasticoAttuale()); setClasseScelta(''); setAulaStudioTipoScuolaScelto(null); }}
                >
                  <Text style={[styles.fasciaText, tipoUtenteScelto === 'studente' && styles.fasciaTextSelected]}>{t('studente', lang)}</Text>
                </TouchableOpacity>
                <TouchableOpacity accessibilityRole="button"
                  style={[styles.fasciaChip, tipoUtenteScelto === 'insegnante' && styles.fasciaSelected]}
                  onPress={() => { setTipoUtenteScelto('insegnante'); setAnnoScolasticoScelto(''); setClasseScelta(''); setAulaStudioTipoScuolaScelto(null); }}
                >
                  <Text style={[styles.fasciaText, tipoUtenteScelto === 'insegnante' && styles.fasciaTextSelected]}>{t('insegnante', lang)}</Text>
                </TouchableOpacity>
              </View>
            )}

            {!soloDatiAulaStudio && tipoUtenteScelto === 'insegnante' && (
              <Text style={[styles.infoTextSmall, { marginBottom: 12 }]}>
                {lang === 'ar'
                  ? 'ستقوم السكرتارية أو المدير بتأكيد أنك معلم. حتى ذلك الحين ستدخل التطبيق كمستخدم.'
                  : 'La Segreteria o il Direttore dovranno confermare che sei un insegnante. Fino ad allora entrerai nell\'app come utente.'}
              </Text>
            )}

            {!soloDatiAulaStudio && tipoUtenteScelto === 'studente' && (
              <>
                <Text style={[styles.label, { marginTop: 4 }]}>{t('annoScolastico', lang)}</Text>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 12 }}>
                  <View style={[styles.datePickerButton, { flex: 1, marginBottom: 0 }]}>
                    <Text style={styles.datePickerButtonText}>{annoScolasticoScelto || annoScolasticoAttuale()}</Text>
                  </View>
                  <TouchableOpacity accessibilityRole="button" style={styles.smallEditBtn} onPress={() => setAnnoScolasticoScelto(annoScolasticoAttuale())}>
                    <Text style={[styles.btnText, { color: isDarkMode ? '#F8FAFC' : '#0F172A' }]}>{t('generaAnnoScolastico', lang)}</Text>
                  </TouchableOpacity>
                </View>
              </>
            )}

            {(soloDatiAulaStudio || tipoUtenteScelto === 'studente') && (
              <>
                {/* MODIFICATO: dati Aula Studio (tipo scuola, classe filtrata, numero di registro) — chiesti qui, una sola volta, non più dentro la sezione Aula Studio. */}
                <Text style={styles.label}>{t('aulaStudioSceglieTipoScuola', lang)}</Text>
                <View style={{ flexDirection: 'row', gap: 10, marginBottom: 12 }}>
                  <TouchableOpacity accessibilityRole="button"
                    style={[styles.fasciaChip, { flex: 1 }, aulaStudioTipoScuolaScelto === 'medie' && styles.fasciaSelected]}
                    onPress={() => { setAulaStudioTipoScuolaScelto('medie'); setClasseScelta(''); }}
                  >
                    <Text style={[styles.fasciaText, aulaStudioTipoScuolaScelto === 'medie' && styles.fasciaTextSelected]}>{t('aulaStudioTipoMedie', lang)}</Text>
                  </TouchableOpacity>
                  <TouchableOpacity accessibilityRole="button"
                    style={[styles.fasciaChip, { flex: 1 }, aulaStudioTipoScuolaScelto === 'ipi' && styles.fasciaSelected]}
                    onPress={() => { setAulaStudioTipoScuolaScelto('ipi'); setClasseScelta(''); }}
                  >
                    <Text style={[styles.fasciaText, aulaStudioTipoScuolaScelto === 'ipi' && styles.fasciaTextSelected]}>{t('aulaStudioTipoIpi', lang)}</Text>
                  </TouchableOpacity>
                </View>

                <Text style={styles.label}>{t('classe', lang)}</Text>
                <TouchableOpacity accessibilityRole="button"
                  style={[styles.datePickerButton, { marginBottom: 12 }, !aulaStudioTipoScuolaScelto && { opacity: 0.5 }]}
                  disabled={!aulaStudioTipoScuolaScelto}
                  onPress={() => setModalScegliClasseRegistrazione(true)}
                >
                  <Text style={styles.datePickerButtonText}>{classeScelta || t('aulaStudioSceglieClasse', lang)}</Text>
                </TouchableOpacity>

                <Text style={styles.label}>{t('aulaStudioNumeroInClasse', lang)}</Text>
                <TextInput accessibilityLabel="12"
                  style={[styles.input, { marginBottom: 12 }]}
                  value={aulaStudioNumeroRegistroScelto}
                  onChangeText={setAulaStudioNumeroRegistroScelto}
                  placeholder="12"
                  placeholderTextColor={colors.placeholder}
                  keyboardType="number-pad"
                />
              </>
            )}

            {!soloDatiAulaStudio && (
              <>
                <Text style={styles.label}>{t('dataNascita', lang)}</Text>
                {Platform.OS === 'web' ? (
                  <input
                    type="date"
                    value={dataNascitaScelta}
                    max={dataLocale()}
                    onChange={(e) => { setDataNascitaScelta(e.target.value); }}
                    style={webDateInputStyle}
                  />
                ) : (
                  <>
                    <TouchableOpacity accessibilityRole="button" style={styles.datePickerButton} onPress={() => setShowDatePickerNascita(true)}>
                      <Text style={styles.datePickerButtonText}>{dataNascitaScelta ? dataNascitaScelta : 'Seleziona data'}</Text>
                    </TouchableOpacity>
                    {showDatePickerNascita && (
                      <DateTimePicker
                        value={dataNascitaObj}
                        mode="date"
                        display={Platform.OS === 'ios' ? 'inline' : 'default'}
                        maximumDate={new Date()}
                        onChange={onChangeDateNascita}
                      />
                    )}
                  </>
                )}
                {!!dataNascitaScelta && (
                  <Text style={[styles.infoTextSmall, { marginTop: 4 }]}>
                    {t('eta', lang)}: {calcolaEta(dataNascitaScelta)} {lang === 'ar' ? 'سنة' : 'anni'}
                  </Text>
                )}
              </>
            )}

            <TouchableOpacity accessibilityRole="button"
              style={[styles.primaryButton, { marginTop: 20 }, salvandoDatiAulaStudio && { opacity: 0.6 }]}
              onPress={soloDatiAulaStudio ? completaDatiAulaStudioEsistente : completaProfilo}
              disabled={salvandoDatiAulaStudio}
            >
              {salvandoDatiAulaStudio ? (
                <ActivityIndicator color={colors.primaryText || '#fff'} />
              ) : (
                <Text style={styles.buttonText}>{t('conferma', lang)}</Text>
              )}
            </TouchableOpacity>
            <TouchableOpacity accessibilityRole="button" onPress={handleLogout} style={{ marginTop: 12 }}>
              <Text style={styles.switchAuthText}>{t('esci', lang)}</Text>
            </TouchableOpacity>
          </ScrollView>
          </KeyboardAvoidingView>
        </View>

        {/* Modale Scegli Classe (registrazione / completamento profilo / dati Aula Studio) */}
        <Modal visible={modalScegliClasseRegistrazione} animationType="fade" transparent onRequestClose={() => setModalScegliClasseRegistrazione(false)}>
          <TouchableOpacity style={styles.modalOverlay} activeOpacity={1} onPress={() => setModalScegliClasseRegistrazione(false)}>
            <View style={[styles.dropdownOptionsList, { maxHeight: '75%' }]}>
              <Text style={[styles.label, { textAlign: 'center', marginBottom: 8 }]}>{t('classe', lang)}</Text>
              <ScrollView>
                {((soloDatiAulaStudio || tipoUtenteScelto === 'studente')
                  ? classiFiltratePerTipoScuola.map((c) => c.nome)
                  : (classiLista.length > 0 ? classiLista.map(c => c.nome) : CLASSI_DISPONIBILI)
                ).length === 0 ? (
                  <Text style={[styles.infoText, { textAlign: 'center', padding: 8 }]}>{t('aulaStudioNessunaClasseDisponibile', lang)}</Text>
                ) : (
                  ((soloDatiAulaStudio || tipoUtenteScelto === 'studente')
                    ? classiFiltratePerTipoScuola.map((c) => c.nome)
                    : (classiLista.length > 0 ? classiLista.map(c => c.nome) : CLASSI_DISPONIBILI)
                  ).map((cls) => {
                    const attivo = classeScelta === cls;
                    return (
                      <TouchableOpacity accessibilityRole="button" key={cls} style={[styles.dropdownOption, attivo && styles.dropdownOptionActive]} onPress={() => { setClasseScelta(cls); setModalScegliClasseRegistrazione(false); }}>
                        <Text style={[styles.dropdownOptionText, attivo && styles.dropdownOptionTextActive]}>{nomeClasseVisibile(cls)}</Text>
                      </TouchableOpacity>
                    );
                  })
                )}
              </ScrollView>
            </View>
          </TouchableOpacity>
        </Modal>
      </SafeAreaView>
    );
  }

  // ==============================================================
  // RENDER PRINCIPALE DELL'APP (DOPO IL PROFILO COMPLETO)
  // ==============================================================

  return (
    <SafeAreaView style={[styles.container, isRTL && { direction: 'rtl' }]}>
      <StatusBar barStyle={isDarkMode ? "light-content" : "dark-content"} />

      {/* Avvisi di aggiornamento dell'app (solo Android/iOS) */}
      <BarraAggiornamentiApp db={db} lang={lang as any} colors={colors as any} />
      <StrisciaIphone lang={lang as any} colors={colors as any} apkUrl={APK_DOWNLOAD_URL} />

      {/* ==========================================================
          HEADER (con nome cliccabile per profilo personale)
          ========================================================== */}
      <View style={styles.header}>
        <View style={[styles.headerSideGroup, { justifyContent: isRTL ? 'flex-end' : 'flex-start' }]}>
          <TouchableOpacity accessibilityRole="button" style={{ flexShrink: 1, minWidth: 0 }} onPress={() => setModalProfiloPersonale(true)} hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}>
            <View style={{ alignItems: isRTL ? 'flex-end' : 'flex-start' }}>
              <Text
                style={[styles.headerTitleCentered, { textAlign: isRTL ? 'right' : 'left' }]}
                numberOfLines={1}
                ellipsizeMode="tail"
                maxFontSizeMultiplier={1.2}
              >{userName}</Text>
              <Text
                style={[styles.headerSubtitleCentered, { textAlign: isRTL ? 'right' : 'left' }]}
                numberOfLines={Platform.OS === 'web' ? 1 : 2}
                adjustsFontSizeToFit={Platform.OS !== 'web'}
                minimumFontScale={Platform.OS !== 'web' ? 0.75 : undefined}
                maxFontSizeMultiplier={1.2}
              >
                {t('ruolo', lang)}: <Text style={styles.roleGold}>
                  {etichettaRuolo(userRole, lang)}
                  {currentUserData.rolePersonalizzato ? ` (${currentUserData.rolePersonalizzato})` : ''}
                </Text>
              </Text>
            </View>
          </TouchableOpacity>
        </View>
        <View style={styles.headerCenterGroup}>
          <AppLogo style={sitoSuTelefono ? { width: 38, height: 38 } : schermoStretto ? { width: 104, height: 36 } : { width: 210, height: 73 }} />
          {!sitoSuTelefono && (
            <Text style={[styles.appNameSmall, schermoStretto && { fontSize: 12, marginTop: 3 }]} numberOfLines={1}>{t('appName', lang)}</Text>
          )}
        </View>
        <View style={[styles.headerSideGroup, { justifyContent: isRTL ? 'flex-start' : 'flex-end' }]}>
          <View style={[styles.headerIconsRow, isRTL ? styles.headerIconsRowRTL : styles.headerIconsRowLTR]}>
            {/* MODIFICATO: tolto dalla barra principale SOLO sull'app
                (Android/iOS) — la lingua resta cambiabile da Impostazioni →
                Preferenze, dove già esisteva la stessa scelta duplicata.
                Sul sito web resta qui, invariato. */}
            {Platform.OS === 'web' && (
              <TouchableOpacity accessibilityRole="button" style={styles.langBtnHeader} onPress={() => setLang(lang === 'it' ? 'ar' : 'it')} hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}>
                <Text style={styles.langTextHeader}>{lang === 'it' ? 'ع' : 'It'}</Text>
              </TouchableOpacity>
            )}
            <TouchableOpacity accessibilityRole="button" accessibilityLabel={lang === 'ar' ? 'الإشعارات' : 'Notifiche'} style={styles.langBtnHeader} onPress={() => setModalNotifiche(true)} hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}>
              <Ionicons name="notifications-outline" size={20} color={colors.accento} />
              {notificheNonLette > 0 && (
                <View style={styles.notificaBadge}>
                  <Text style={styles.notificaBadgeText}>{notificheNonLette > 9 ? `${numArabo(9, lang)}+` : numArabo(notificheNonLette, lang)}</Text>
                </View>
              )}
            </TouchableOpacity>
            <TouchableOpacity accessibilityRole="button" accessibilityLabel={t('esci', lang)} onPress={handleLogout} style={[styles.logoutBtn, schermoStretto && { paddingHorizontal: 12, paddingVertical: 10 }]} hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}>
              {schermoStretto
                ? <Ionicons name="log-out-outline" size={20} color={colors.textMain} />
                : <Text style={styles.logoutText}>{t('esci', lang)}</Text>}
            </TouchableOpacity>
          </View>
        </View>
      </View>

      {/* ==========================================================
          MODALE MANUALI (guida interattiva per tutti; download IT/AR
          dei manuali amministrativi solo per gestore/segreteria/direzione)
          ========================================================== */}
      <Modal
        visible={showManualiChoice}
        transparent
        animationType="fade"
        onRequestClose={() => setShowManualiChoice(false)}
      >
        <View style={qrStyles.overlay}>
          <View style={qrStyles.box}>
            <Text style={qrStyles.title}>{t('manualiSceltaTitolo', lang)}</Text>
            <TouchableOpacity accessibilityRole="button"
              style={qrStyles.choiceBtn}
              onPress={() => { Linking.openURL(GUIDA_UTENTI_URL); setShowManualiChoice(false); }}
            >
              <Text style={qrStyles.choiceBtnText}>🧭 {t('manualiGuidaInterattiva', lang)}</Text>
            </TouchableOpacity>
            {canVedereManualiAmministrativi && (
              <>
                <TouchableOpacity accessibilityRole="button"
                  style={qrStyles.choiceBtn}
                  onPress={() => apriManuale('it')}
                  disabled={!!manualeInCaricamento}
                >
                  {manualeInCaricamento === 'it'
                    ? <ActivityIndicator color={colors.primary} />
                    : <Text style={qrStyles.choiceBtnText}>📄 {t('manualiScaricaAmminIt', lang)}</Text>}
                </TouchableOpacity>
                <TouchableOpacity accessibilityRole="button"
                  style={qrStyles.choiceBtn}
                  onPress={() => apriManuale('ar')}
                  disabled={!!manualeInCaricamento}
                >
                  {manualeInCaricamento === 'ar'
                    ? <ActivityIndicator color={colors.primary} />
                    : <Text style={qrStyles.choiceBtnText}>📄 {t('manualiScaricaAmminAr', lang)}</Text>}
                </TouchableOpacity>
              </>
            )}
            <TouchableOpacity accessibilityRole="button"
              style={qrStyles.closeBtn}
              onPress={() => setShowManualiChoice(false)}
            >
              <Text style={qrStyles.closeBtnText}>{t('annulla', lang)}</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* ==========================================================
          MODALE NOTIFICHE
          ========================================================== */}
      <Modal visible={modalNotifiche} transparent animationType="fade" onRequestClose={() => setModalNotifiche(false)}>
        <View style={styles.modalOverlay}>
          <View style={styles.modalContentFixed}>
            <View style={styles.modalHeaderFixed}>
              <Text style={styles.modalTitle}>{t('centroNotifiche', lang)}</Text>
              <TouchableOpacity accessibilityRole="button" accessibilityLabel={lang === 'ar' ? 'إغلاق' : 'Chiudi'} onPress={() => setModalNotifiche(false)}>
                <Text style={styles.closeText}>✕</Text>
              </TouchableOpacity>
            </View>
            <ScrollView style={styles.modalBodyScrollable}>
              {notificheLista.length === 0 && (
                <Text style={styles.diarioVuoto}>{t('nessunaNotifica', lang)}</Text>
              )}
              {notificheLista.map((n) => (
                <TouchableOpacity
                  key={n.id}
                  style={[styles.diarioVoce, n.letta ? styles.diarioVoceLetta : styles.diarioVoceNonLetta]}
                  onPress={() => {
                    if (!n.letta) segnaNotificaComeLetta(n.id);
                    if (n.richiestaTurnoId) {
                      setModalNotifiche(false);
                      setVistaAttiva('aulaStudio');
                      setRichiestaTurnoDaAprireId(n.richiestaTurnoId);
                    }
                  }}
                >
                  <View style={styles.diarioVoceHeader}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexShrink: 1 }}>
                      {!n.letta && <View style={styles.diarioPallino} />}
                      <Text style={[styles.diarioAutore, n.letta && styles.diarioAutoreLetta]}>{n.titolo}</Text>
                    </View>
                    <Text style={styles.diarioTimestamp}>{formattaDataOra(n.createdAt, lang)}</Text>
                  </View>
                  <Text style={styles.diarioTesto}>{n.corpo}</Text>
                  <TouchableOpacity accessibilityRole="button"
                    onPress={() => eliminaNotifica(n.id)}
                    hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                    style={{ alignSelf: isRTL ? 'flex-start' : 'flex-end', marginTop: 6 }}
                  >
                    <Text style={[styles.switchAuthText, { color: colors.danger }]}>{t('cancella', lang)}</Text>
                  </TouchableOpacity>
                </TouchableOpacity>
              ))}
            </ScrollView>
            {notificheNonLette > 0 && (
              <View style={styles.modalFooterFixed}>
                <TouchableOpacity accessibilityRole="button" style={styles.addButton} onPress={segnaTutteLeNotificheComeLette}>
                  <Text style={styles.addButtonText}>{t('segnaTutteLette', lang)}</Text>
                </TouchableOpacity>
              </View>
            )}
          </View>
        </View>
      </Modal>

      {erroreDati && (
        <View style={{ backgroundColor: colors.warning, paddingVertical: 8, paddingHorizontal: 16 }} accessibilityRole="alert">
          <Text style={{ color: colors.warningText, fontSize: 13, fontWeight: '600', textAlign: 'center' }}>
            {lang === 'ar' ? 'البيانات غير محدثة. أعد فتح الصفحة أو تحقق من الاتصال.' : 'I dati potrebbero non essere aggiornati. Riapri la pagina o controlla la connessione.'}
          </Text>
        </View>
      )}

      {/* ==========================================================
          NAVIGAZIONE SUPERIORE (schermi larghi)
          ========================================================== */}
      {!schermoStretto && (
        <View style={styles.navBar}>
          <TouchableOpacity accessibilityRole="button" onPress={() => { setVistaAttiva('home'); setSezioneSelezionata(null); }}>
            <Text style={[styles.navItem, vistaAttiva === 'home' && styles.navActive]}>{t('navHome', lang)}</Text>
          </TouchableOpacity>
          {!canApprovarePrenotazioni && (
            <TouchableOpacity accessibilityRole="button" onPress={() => setVistaAttiva('calendario')}>
              <Text style={[styles.navItem, vistaAttiva === 'calendario' && styles.navActive]}>{t('navCalendario', lang)}</Text>
            </TouchableOpacity>
          )}
          {canApprovarePrenotazioni && (
            <TouchableOpacity accessibilityRole="button" onPress={() => setVistaAttiva('gestione')}>
              <Text style={[styles.navItem, vistaAttiva === 'gestione' && styles.navActive]}>{t('navGestione', lang)}</Text>
            </TouchableOpacity>
          )}
          <TouchableOpacity accessibilityRole="button" onPress={() => setVistaAttiva('manutenzione')}>
            <Text style={[styles.navItem, vistaAttiva === 'manutenzione' && styles.navActive]}>{t('navManutenzione', lang)}</Text>
          </TouchableOpacity>
          {/* "Aula Studio" è stata spostata come voce nella Home: vedi styles.cardGrid in VISTA HOME. */}
          <TouchableOpacity accessibilityRole="button" onPress={() => setVistaAttiva('impostazioni')}>
            <Text style={[styles.navItem, vistaAttiva === 'impostazioni' && styles.navActive]}>{t('navImpostazioni', lang)}</Text>
          </TouchableOpacity>
        </View>
      )}

   
   {/* ==========================================================
          CONTENUTO PRINCIPALE (con watermark)
          ========================================================== */}
      <View style={{ flex: 1 }}>
        <Image
          source={LOGO_WATERMARK}
          style={[styles.contentWatermark, { width: watermarkSize, height: watermarkSize, right: watermarkOffset, bottom: watermarkOffsetY, pointerEvents: 'none' }] as any}
          resizeMode="contain"
        />

        {/* ------ VISTA HOME (sezioni) ------ */}
        {vistaAttiva === 'home' && !sezioneSelezionata && (
          <ScrollView contentContainerStyle={styles.bodyContent}>
            {(userRole === 'utente' || userRole === 'studente') && currentUserData?.richiestaInsegnante === 'in attesa' && (
              <View style={[styles.aulaCard, { borderColor: colors.warning, borderWidth: 1 }]}>
                <Text style={[styles.infoText, { flex: 1 }]}>
                  ⏳ {lang === 'ar'
                    ? 'طلبك كمعلم بانتظار تأكيد السكرتارية أو المدير.'
                    : 'La tua richiesta come insegnante è in attesa di conferma della Segreteria o del Direttore.'}
                </Text>
              </View>
            )}
            <HomeRiepilogo
              lang={lang as any}
              isRTL={isRTL}
              colors={colors as any}
              emailUtente={user?.email}
              prenotazioni={prenotazioni}
              aulePrenotabili={aule.filter((a) => {
                const sez = sezioniLista.find((x) => x.nome === a.sezione);
                return !!sez && puoVedereSezione(currentUserData, sez) && !isAulaSospesa(a);
              })}
              fasce={FASCE_ORARIE}
              nomeAula={(nome) => risolviNomeAula(nome, lang)}
              onPrenota={(aula) => { setSezioneSelezionata(aula.sezione); setVistaAttiva('aule'); setAulaInPrenotazione(aula); }}
            />
            <View style={styles.cardGrid}>
              {sezioniLista
                .filter((sez) => puoVedereSezione(currentUserData, sez))
                .map((sez) => {
                const isAulaStudio = sez.speciale === 'aulaStudio';
                return (
                  <View key={sez.id} style={styles.cleanCardRow}>
                    <TouchableOpacity accessibilityRole="button"
                      style={styles.cleanCard}
                      onPress={() => {
                        if (isAulaStudio) {
                          setVistaAttiva('aulaStudio');
                        } else {
                          setSezioneSelezionata(sez.nome);
                          setVistaAttiva('aule');
                        }
                      }}
                    >
                      <Text style={styles.cleanCardText}>{risolviNomeSezione(sez.nome, lang)}</Text>
                      {(isAulaStudio ? (!aulaStudioPrenotazioniAttive.medie && !aulaStudioPrenotazioniAttive.ipi) : sez.sospesa === true) && (
                        <Text style={[styles.aulaDesc, { textAlign: 'center', marginTop: 4 }]}>{t('sospesaBadge', lang)}</Text>
                      )}
                    </TouchableOpacity>
                  </View>
                );
              })}
            </View>
            {/* La gestione di sezioni/aule (aggiungi, rinomina, riordina, elimina) si trova ora in
                Impostazioni → Aule: qui la Home resta di sola navigazione. */}
          </ScrollView>
        )}

        {/* ------ VISTA AULE ------ */}
        {vistaAttiva === 'aule' && sezioneSelezionata && !vedeSezioneSelezionata && (
          <ScrollView contentContainerStyle={styles.bodyContent}>
            <Text style={styles.infoText}>{lang === 'ar' ? 'هذا القسم غير متاح لحسابك.' : 'Questa sezione non è disponibile per il tuo account.'}</Text>
          </ScrollView>
        )}
        {vistaAttiva === 'aule' && sezioneSelezionata && vedeSezioneSelezionata && (
          <ScrollView contentContainerStyle={styles.bodyContent}>
            <View style={styles.sectionTitleRow}>
              <Text style={styles.sectionHeaderTitle}>{risolviNomeSezione(sezioneSelezionata, lang)}</Text>
            </View>
            {sezioneSospesa(sezioneSelezionata) && (
              <Text style={[styles.infoTextSmall, { marginBottom: 10 }]}>⏸ {t('prenotazioniSospeseMessaggio', lang)}</Text>
            )}
            {(() => {
              const auleSezione = auleTutte.filter((a) => a.sezione === sezioneSelezionata).sort((a, b) => (a.ordine ?? 0) - (b.ordine ?? 0));
              const classiSezione = auleSezione.filter((a) => a.daClasse);
              const altreAule = auleSezione.filter((a) => !a.daClasse);
              const cardAula = (aula) => (
                <View key={aula.id} style={styles.aulaCard}>
                  <View>
                    <Text style={styles.aulaTitle}>{risolviNomeAula(aula.nome, lang)}</Text>
                    {(!aula.daClasse || aula.capienza) ? (
                      <Text style={styles.aulaDesc}>{t('capienza', lang)}: {numArabo(aula.capienza, lang)}</Text>
                    ) : null}
                  </View>
                  <View style={{ flexDirection: 'row', gap: 6, alignItems: 'center', flexWrap: 'wrap' }}>
                    {isAulaSospesa(aula) ? (
                      <View style={[styles.primaryButtonSmall, { backgroundColor: colors.moveBtn }]}>
                        <Text style={[styles.buttonTextSmall, { color: isDarkMode ? '#F8FAFC' : '#0F172A' }]}>{t('sospesaBadge', lang)}</Text>
                      </View>
                    ) : (
                      <TouchableOpacity accessibilityRole="button" style={styles.primaryButtonSmall} onPress={() => setAulaInPrenotazione(aula)}>
                        <Text style={styles.buttonTextSmall}>{t('prenota', lang)}</Text>
                      </TouchableOpacity>
                    )}
                  </View>
                </View>
              );
              // Pagina "Classi": tutte le classi del reparto, schede identiche alle altre aule.
              if (classiAperte && classiSezione.length > 0) {
                return (
                  <>
                    <TouchableOpacity accessibilityRole="button" style={{ alignSelf: isRTL ? 'flex-end' : 'flex-start', marginBottom: 12 }} onPress={() => setClassiAperte(false)}>
                      <Text style={styles.switchAuthText}>{isRTL ? '›' : '‹'} {t('torna', lang)}</Text>
                    </TouchableOpacity>
                    <Text style={[styles.sectionHeaderTitle, { fontSize: 15, marginBottom: 8 }]}>{t('classiVoce', lang)}</Text>
                    {classiSezione.map(cardAula)}
                  </>
                );
              }
              return (
                <>
                  {classiSezione.length > 0 && (
                    <TouchableOpacity accessibilityRole="button" key="voce-classi" style={styles.aulaCard} onPress={() => setClassiAperte(true)}>
                      <View>
                        <Text style={styles.aulaTitle}>{t('classiVoce', lang)}</Text>
                        <Text style={styles.aulaDesc}>{t('classiConteggio', lang, classiSezione.length)}</Text>
                      </View>
                      <Text style={styles.settingsMenuItemChevron}>{isRTL ? '‹' : '›'}</Text>
                    </TouchableOpacity>
                  )}
                  {altreAule.map(cardAula)}
                </>
              );
            })()}
          </ScrollView>
        )}

        {/* ------ VISTA CALENDARIO ------ */}
        {vistaAttiva === 'calendario' && (() => {
          const prenotazioniValide = prenotazioni.filter((p) => p.stato !== 'Rifiutata');
          const meseCorrenteStr = oggiStr.substring(0, 7);
          const mesiDisponibili: string[] = [];
          for (let i = 0; i <= MESI_MASSIMI_PRENOTAZIONE; i++) {
            const d = new Date();
            d.setDate(1);
            d.setMonth(d.getMonth() + i);
            mesiDisponibili.push(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`);
          }
          const selezioneAttiva = calendarioMeseSelezionato !== null ? calendarioMeseSelezionato : meseCorrenteStr;
          const [annoSel, meseSel] = selezioneAttiva.split('-').map(Number);
          const giorniNelMese = new Date(annoSel, meseSel, 0).getDate();
          const prenotazioniGiorno = (giornoStr) => prenotazioniValide.filter((p) => p.data === giornoStr);
          const prenotazioniDelGiornoSelezionato = giornoCalendarioSelezionato ? prenotazioniGiorno(giornoCalendarioSelezionato) : [];

          return (
            <ScrollView contentContainerStyle={styles.bodyContent}>
              <Text style={[styles.sectionHeaderTitle, { marginBottom: 24 }]}>{t('calendarioPubblico', lang)}</Text>

              <TouchableOpacity accessibilityRole="button" style={styles.dropdownTrigger} onPress={() => setFiltroMeseCalendarioDropdownAperto(true)}>
                <Text style={styles.dropdownTriggerText}>{formattaMeseAnno(selezioneAttiva, lang)}</Text>
                <Text style={styles.dropdownArrow}>▼</Text>
              </TouchableOpacity>

              <Modal visible={filtroMeseCalendarioDropdownAperto} animationType="fade" transparent onRequestClose={() => setFiltroMeseCalendarioDropdownAperto(false)}>
                <TouchableOpacity style={styles.modalOverlay} activeOpacity={1} onPress={() => setFiltroMeseCalendarioDropdownAperto(false)}>
                  <View style={styles.dropdownOptionsList}>
                    {mesiDisponibili.map((ym) => {
                      const attivo = selezioneAttiva === ym;
                      return (
                        <TouchableOpacity accessibilityRole="button" key={ym} style={[styles.dropdownOption, attivo && styles.dropdownOptionActive]} onPress={() => { setCalendarioMeseSelezionato(ym); setFiltroMeseCalendarioDropdownAperto(false); }}>
                          <Text style={[styles.dropdownOptionText, attivo && styles.dropdownOptionTextActive]}>{formattaMeseAnno(ym, lang)}</Text>
                        </TouchableOpacity>
                      );
                    })}
                  </View>
                </TouchableOpacity>
              </Modal>

              <View style={{ flexDirection: 'row', gap: 16, marginBottom: 16 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                  <View style={[styles.dayLegendDot, { backgroundColor: colors.success }]} />
                  <Text style={styles.infoTextSmall}>{lang === 'ar' ? 'متاح' : 'Libero'}</Text>
                </View>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                  <View style={[styles.dayLegendDot, { backgroundColor: colors.danger }]} />
                  <Text style={styles.infoTextSmall}>{lang === 'ar' ? 'محجوز' : 'Occupato'}</Text>
                </View>
              </View>

              <View style={styles.dayGrid}>
                {Array.from({ length: giorniNelMese }, (_, i) => i + 1).map((giorno) => {
                  const giornoStr = `${selezioneAttiva}-${String(giorno).padStart(2, '0')}`;
                  const passato = giornoStr < oggiStr;
                  const occupato = prenotazioniGiorno(giornoStr).length > 0;
                  return (
                    <TouchableOpacity accessibilityRole="button"
                      key={giornoStr}
                      style={[
                        styles.dayButton,
                        passato ? styles.dayButtonPast : (occupato ? styles.dayButtonBusy : styles.dayButtonFree)
                      ]}
                      onPress={() => setGiornoCalendarioSelezionato(giornoStr)}
                    >
                      <Text style={[styles.dayButtonText, passato && styles.dayButtonTextPast]}>{numArabo(giorno, lang)}</Text>
                    </TouchableOpacity>
                  );
                })}
              </View>

              <Modal visible={giornoCalendarioSelezionato !== null} animationType="slide" transparent onRequestClose={() => setGiornoCalendarioSelezionato(null)}>
                <View style={styles.modalOverlay}>
                  <View style={styles.modalContentFixed}>
                    <View style={styles.modalHeaderFixed}>
                      <Text style={styles.modalTitle}>{dataArabo(giornoCalendarioSelezionato, lang)}</Text>
                      <TouchableOpacity accessibilityRole="button" accessibilityLabel={lang === 'ar' ? 'إغلاق' : 'Chiudi'} onPress={() => setGiornoCalendarioSelezionato(null)}><Text style={styles.closeText}>✕</Text></TouchableOpacity>
                    </View>
                    <ScrollView style={styles.modalBodyScrollable}>
                      {prenotazioniDelGiornoSelezionato.length === 0 && (
                        <Text style={styles.infoText}>{t('nessunaPrenotazione', lang)}</Text>
                      )}
                      {prenotazioniDelGiornoSelezionato.map((p) => {
                        const isMia = p.utenteEmail === user?.email;
                        return (
                          <View key={p.id} style={styles.calRow}>
                            <Text style={styles.calRowText} numberOfLines={2} ellipsizeMode="tail">
                              <Text style={styles.calRowAula}>{risolviNomeAula(p.aulaNome, lang)}</Text>
                              {'  '}({risolviNomeSezione(p.sezione, lang)}) · {numArabo(p.fasce.join(', '), lang)} —{' '}
                              <Text style={isMia ? styles.calRowMia : styles.calRowOccupata}>
                                {isMia ? t('tua', lang, p.stato === 'In attesa' ? t('inAttesa', lang) : p.stato === 'Approvata' ? t('approvata', lang) : p.stato === 'Rifiutata' ? t('rifiutata', lang) : p.stato) : t('occupata', lang)}
                              </Text>
                            </Text>
                            {isMia && (
                              <TouchableOpacity accessibilityRole="button" accessibilityLabel={lang === 'ar' ? 'إغلاق' : 'Chiudi'} style={styles.calDeleteBtn} onPress={() => { eliminaPrenotazione(p.id); setGiornoCalendarioSelezionato(null); }}>
                                <Text style={[styles.calDeleteBtnText, { color: isDarkMode ? '#F8FAFC' : '#0F172A' }]}>✕</Text>
                              </TouchableOpacity>
                            )}
                          </View>
                        );
                      })}
                    </ScrollView>
                  </View>
                </View>
              </Modal>
            </ScrollView>
          );
        })()}

        {/* ------ VISTA AULA STUDIO ------ */}
        {vistaAttiva === 'aulaStudio' && !vedeAulaStudio && (
          <ScrollView contentContainerStyle={styles.bodyContent}>
            <Text style={styles.infoText}>{lang === 'ar' ? 'هذا القسم غير متاح لحسابك.' : 'Questa sezione non è disponibile per il tuo account.'}</Text>
          </ScrollView>
        )}
        {vistaAttiva === 'aulaStudio' && vedeAulaStudio && (
          canGestireAulaStudio ? (
            <AulaStudioResponsabileView
              db={db}
              user={user}
              userName={userName}
              userRole={userRole}
              lang={lang as any}
              isRTL={isRTL}
              colors={colors as any}
              t={t}
              mostraAlert={mostraAlert}
              canGestireAulaStudio={canGestireAulaStudio}
              registraAttivita={registraAttivita}
              inviaNotificaConPreferenza={inviaNotificaConPreferenza}
              scriviECondividiExcel={scriviECondividiExcel}
              classiLista={classiLista}
              profiloAulaStudio={profiloAulaStudio}
              onProfiloAulaStudioSalvato={() => {}}
              gestoriAulaStudio={gestoriAulaStudio}
              richiestaTurnoDaAprireId={richiestaTurnoDaAprireId}
              onRichiestaTurnoAperta={() => setRichiestaTurnoDaAprireId(null)}
              insegnantiAulaStudio={insegnantiAulaStudio}
            />
          ) : userRole === 'studente' ? (
            <AulaStudioStudentView
              db={db}
              user={user}
              userName={userName}
              userRole={userRole}
              lang={lang as any}
              isRTL={isRTL}
              colors={colors as any}
              t={t}
              mostraAlert={mostraAlert}
              canGestireAulaStudio={canGestireAulaStudio}
              registraAttivita={registraAttivita}
              inviaNotificaConPreferenza={inviaNotificaConPreferenza}
              scriviECondividiExcel={scriviECondividiExcel}
              classiLista={classiLista}
              profiloAulaStudio={profiloAulaStudio}
              onProfiloAulaStudioSalvato={() => {}}
              gestoriAulaStudio={gestoriAulaStudio}
            />
          ) : userRole === 'insegnante' ? (
            <AulaStudioTurniView
              db={db}
              user={user}
              userName={userName}
              userRole={userRole}
              lang={lang as any}
              isRTL={isRTL}
              colors={colors as any}
              t={t}
              mostraAlert={mostraAlert}
              canGestireAulaStudio={canGestireAulaStudio}
              registraAttivita={registraAttivita}
              inviaNotificaConPreferenza={inviaNotificaConPreferenza}
              scriviECondividiExcel={scriviECondividiExcel}
              classiLista={classiLista}
              profiloAulaStudio={profiloAulaStudio}
              onProfiloAulaStudioSalvato={() => {}}
              gestoriAulaStudio={gestoriAulaStudio}
              richiestaTurnoDaAprireId={richiestaTurnoDaAprireId}
              onRichiestaTurnoAperta={() => setRichiestaTurnoDaAprireId(null)}
            />
          ) : (
            <ScrollView contentContainerStyle={styles.bodyContent}>
              <Text style={styles.infoText}>{t('aulaStudioSoloStudenti', lang)}</Text>
            </ScrollView>
          )
        )}

        {/* ------ VISTA MANUTENZIONE ------ */}
        {vistaAttiva === 'manutenzione' && (() => {
          const auleOrdinate = [...auleTutte].sort((a, b) => (a.sezione || '').localeCompare(b.sezione || '') || (a.nome || '').localeCompare(b.nome || ''));
          const meseCorrenteYYYYMM = new Date().toISOString().slice(0, 7);
          const segnalazioniPropriaVisibilita = manutenzioneLista.filter((s) =>
            canGestireManutenzione || s.utenteEmail === user.email
          );
          const segnalazioniVisibili = segnalazioniPropriaVisibilita.filter((s) => {
            if (s.stato !== 'Risolto') return true;
            const meseRisoluzione = (s.tsRisoluzione || s.data || '').slice(0, 7);
            return meseRisoluzione >= meseCorrenteYYYYMM;
          });
          const segnalazioniFiltrate = segnalazioniVisibili
            .filter((s) => filtroStatoManutenzione === 'Tutte' ? true : s.stato === filtroStatoManutenzione)
            .sort((a, b) => (b.tsSegnalazione || b.data || '').localeCompare(a.tsSegnalazione || a.data || ''));

          const etichettaStatoManutenzione = t(
            filtroStatoManutenzione === 'Da risolvere' ? 'daRisolvere'
              : filtroStatoManutenzione === 'In lavorazione' ? 'inLavorazione'
              : filtroStatoManutenzione === 'Risolto' ? 'risolto' : 'tutte',
            lang
          );
          const coloreStato = (stato) => stato === 'Risolto' ? colors.success : stato === 'In lavorazione' ? colors.primary : colors.danger;
          const etichettaStatoBreve = (stato) => stato === 'Risolto' ? t('risolto', lang) : stato === 'In lavorazione' ? t('inLavorazione', lang) : t('daRisolvere', lang);
          const s = segnalazioneDettaglio;
          const puoVedereDiario = s && canGestireManutenzione && !!s.tsPresaInCarico;
          const puoScrivereDiario = s && (isManutentore || userRole === 'economo') && !!s.tsPresaInCarico;

          return (
            <ScrollView contentContainerStyle={styles.bodyContent}>
              <View style={Platform.OS === 'web' ? styles.manutenzioneWebOuter : null}>
              {/* Su web il blocco occupa tutta la larghezza del contenuto (come Home, Gestione e Impostazioni):
                  prima si restringeva alla larghezza del contenuto e, con la lista vuota, restava stretto al centro. */}
              <View style={Platform.OS === 'web' ? { width: '100%' } : undefined}>
              <View style={styles.sectionTitleRow}>
                <Text style={styles.sectionHeaderTitle}>{t('navManutenzione', lang)}</Text>
                <TouchableOpacity accessibilityRole="button" style={styles.addButton} onPress={() => setModalNuovaSegnalazione(true)}>
                  <Text style={styles.addButtonText}>{t('nuovaSegnalazione', lang)}</Text>
                </TouchableOpacity>
              </View>

              <TouchableOpacity accessibilityRole="button" style={styles.dropdownTrigger} onPress={() => setFiltroStatoManutenzioneDropdownAperto(true)}>
                <Text style={styles.dropdownTriggerText}>{t('stato', lang)}: {etichettaStatoManutenzione}</Text>
                <Text style={styles.dropdownArrow}>▼</Text>
              </TouchableOpacity>

              <Modal visible={filtroStatoManutenzioneDropdownAperto} animationType="fade" transparent onRequestClose={() => setFiltroStatoManutenzioneDropdownAperto(false)}>
                <TouchableOpacity style={styles.modalOverlay} activeOpacity={1} onPress={() => setFiltroStatoManutenzioneDropdownAperto(false)}>
                  <View style={styles.dropdownOptionsList}>
                    {[['Da risolvere', 'daRisolvere'], ['In lavorazione', 'inLavorazione'], ['Risolto', 'risolto'], ['Tutte', 'tutte']].map(([valore, chiave]) => {
                      const attivo = filtroStatoManutenzione === valore;
                      return (
                        <TouchableOpacity accessibilityRole="button" key={valore} style={[styles.dropdownOption, attivo && styles.dropdownOptionActive]} onPress={() => { setFiltroStatoManutenzione(valore); setFiltroStatoManutenzioneDropdownAperto(false); }}>
                          <Text style={[styles.dropdownOptionText, attivo && styles.dropdownOptionTextActive]}>{t(chiave, lang)}</Text>
                        </TouchableOpacity>
                      );
                    })}
                  </View>
                </TouchableOpacity>
              </Modal>

              {segnalazioniFiltrate.length === 0 && (
                <Text style={styles.infoText}>{t('nessunaSegnalazione', lang)}</Text>
              )}

              {segnalazioniFiltrate.length > 0 && (
                Platform.OS === 'android' ? (
                  <View style={[styles.tableCard, { width: '100%' }]}>
                    <View style={styles.tableHeaderRow}>
                      <Text style={[styles.tableHeaderCell, { flex: 1.4 }]}>{t('colAula', lang)}</Text>
                      <Text style={[styles.tableHeaderCell, styles.tableColStato]}>{t('colStato', lang)}</Text>
                    </View>
                    {segnalazioniFiltrate.map((riga, idx) => {
                      const RigaTabella = canGestireManutenzione ? TouchableOpacity : View;
                      const propsRiga = canGestireManutenzione
                        ? { onPress: () => { setNuovaVoceDiario(''); setSegnalazioneDettaglio(riga); } }
                        : {};
                      return (
                        <RigaTabella key={riga.id} style={[styles.tableRow, idx % 2 === 1 && styles.tableRowAlt]} {...propsRiga}>
                          {/* Su Android, niente scroll orizzontale in questa vista compatta: il testo va a
                              capo invece di troncare con "…" (stesso pattern già usato nella lista Utenti). */}
                          <Text style={[styles.tableCell, { flex: 1.4 }]}>{risolviNomeAula(riga.aulaNome, lang)}{riga.sezione ? ` (${risolviNomeSezione(riga.sezione, lang)})` : ''}</Text>
                          <View style={styles.tableColStato}>
                            <View style={[styles.statoBadge, { backgroundColor: coloreStato(riga.stato) }]}>
                              <Text style={styles.statoBadgeText}>{etichettaStatoBreve(riga.stato)}</Text>
                            </View>
                          </View>
                        </RigaTabella>
                      );
                    })}
                  </View>
                ) : (
                <ScrollView horizontal showsHorizontalScrollIndicator={true} style={styles.tableScrollWrap}>
                  {/* minWidth:'100%' invece di un valore fisso: su schermi larghi la tabella usa
                      tutto lo spazio disponibile nel contenitore (fino a bodyContent, 820px)
                      invece di restare bloccata a 520px con la colonna Aula troppo stretta. */}
                  <View style={[styles.tableCard, styles.tableCardScrollable, { minWidth: '100%' }]}>
                    <View style={styles.tableHeaderRow}>
                      <Text style={[styles.tableHeaderCell, styles.tableColAula]}>{t('colAula', lang)}</Text>
                      <Text style={[styles.tableHeaderCell, styles.tableColUtente]}>{t('colSegnalatoDa', lang)}</Text>
                      <Text style={[styles.tableHeaderCell, styles.tableColTipo]}>{t('colTipoGuasto', lang)}</Text>
                      <Text style={[styles.tableHeaderCell, styles.tableColStato]}>{t('colStato', lang)}</Text>
                      <Text style={[styles.tableHeaderCell, styles.tableColData]}>{t('colData', lang)}</Text>
                    </View>
                    {segnalazioniFiltrate.map((riga, idx) => {
                      const RigaTabella = canGestireManutenzione ? TouchableOpacity : View;
                      const propsRiga = canGestireManutenzione
                        ? { onPress: () => { setNuovaVoceDiario(''); setSegnalazioneDettaglio(riga); } }
                        : {};
                      return (
                        <RigaTabella key={riga.id} style={[styles.tableRow, idx % 2 === 1 && styles.tableRowAlt]} {...propsRiga}>
                          <Text style={[styles.tableCell, styles.tableColAula]} numberOfLines={1}>{risolviNomeAula(riga.aulaNome, lang)}{riga.sezione ? ` (${risolviNomeSezione(riga.sezione, lang)})` : ''}</Text>
                          <Text style={[styles.tableCell, styles.tableColUtente]} numberOfLines={1}>{riga.utenteNome}</Text>
                          <Text style={[styles.tableCell, styles.tableColTipo]} numberOfLines={1}>{etichettaTipoGuasto(riga.tipoGuasto, lang)}</Text>
                          <View style={styles.tableColStato}>
                            <View style={[styles.statoBadge, { backgroundColor: coloreStato(riga.stato) }]}>
                              <Text style={styles.statoBadgeText}>{etichettaStatoBreve(riga.stato)}</Text>
                            </View>
                          </View>
                          <Text style={[styles.tableCell, styles.tableColData]}>{dataArabo(riga.data, lang)}</Text>
                        </RigaTabella>
                      );
                    })}
                  </View>
                </ScrollView>
                )
              )}
              </View>
              </View>

              {/* Modale nuova segnalazione */}
              <Modal visible={modalNuovaSegnalazione} animationType="slide" transparent onRequestClose={() => setModalNuovaSegnalazione(false)}>
                <View style={styles.modalOverlay}>
                  <View style={styles.modalContentFixed}>
                    <View style={styles.modalHeaderFixed}>
                      <Text style={styles.modalTitle}>{t('segnalaGuasto', lang)}</Text>
                      <TouchableOpacity accessibilityRole="button" accessibilityLabel={lang === 'ar' ? 'إغلاق' : 'Chiudi'} onPress={() => setModalNuovaSegnalazione(false)}><Text style={styles.closeText}>✕</Text></TouchableOpacity>
                    </View>
                    <ScrollView style={styles.modalBodyScrollable} keyboardShouldPersistTaps="handled">
                      <Text style={styles.label}>{t('selezionaAula', lang)}</Text>
                      <TouchableOpacity accessibilityRole="button" style={styles.dropdownTrigger} onPress={() => setAulaManutenzioneDropdownAperto(true)}>
                        <Text style={styles.dropdownTriggerText}>{aulaManutenzioneSelezionata ? `${risolviNomeAula(aulaManutenzioneSelezionata.nome, lang)} (${risolviNomeSezione(aulaManutenzioneSelezionata.sezione, lang)})` : t('selezionaAula', lang)}</Text>
                        <Text style={styles.dropdownArrow}>▼</Text>
                      </TouchableOpacity>

                      <Modal visible={aulaManutenzioneDropdownAperto} animationType="fade" transparent onRequestClose={() => setAulaManutenzioneDropdownAperto(false)}>
                        <TouchableOpacity style={styles.modalOverlay} activeOpacity={1} onPress={() => setAulaManutenzioneDropdownAperto(false)}>
                          <View style={styles.dropdownOptionsList}>
                            <ScrollView style={{ maxHeight: 400 }}>
                              {auleOrdinate.map((a) => {
                                const attivo = aulaManutenzioneSelezionata?.id === a.id;
                                return (
                                  <TouchableOpacity accessibilityRole="button" key={a.id} style={[styles.dropdownOption, attivo && styles.dropdownOptionActive]} onPress={() => { setAulaManutenzioneSelezionata(a); setAulaManutenzioneDropdownAperto(false); }}>
                                    <Text style={[styles.dropdownOptionText, attivo && styles.dropdownOptionTextActive]}>{risolviNomeAula(a.nome, lang)} ({risolviNomeSezione(a.sezione, lang)})</Text>
                                  </TouchableOpacity>
                                );
                              })}
                            </ScrollView>
                          </View>
                        </TouchableOpacity>
                      </Modal>

                      <Text style={styles.label}>{t('tipoGuasto', lang)}</Text>
                      <View style={styles.fasceGrid}>
                        {['elettrico', 'informatico', 'strutturale', 'altro'].map((tipo) => {
                          const selezionato = tipoGuastoSelezionato === tipo;
                          return (
                            <TouchableOpacity accessibilityRole="button" key={tipo} style={[styles.fasciaChip, selezionato && styles.fasciaSelected]} onPress={() => setTipoGuastoSelezionato(tipo)}>
                              <Text style={[styles.fasciaText, selezionato && styles.fasciaTextSelected]}>{etichettaTipoGuasto(tipo, lang)}</Text>
                            </TouchableOpacity>
                          );
                        })}
                      </View>

                      <Text style={styles.label}>{t('descrizioneGuastoLabel', lang)}</Text>
                      <TextInput accessibilityLabel={t('descrizioneGuastoPlaceholder', lang)}
                        style={[styles.input, { height: 90, textAlignVertical: 'top' }]}
                        placeholder={t('descrizioneGuastoPlaceholder', lang)}
                        placeholderTextColor={colors.placeholder}
                        value={descrizioneGuasto}
                        onChangeText={setDescrizioneGuasto}
                        multiline
                      />
                    </ScrollView>
                    <View style={styles.modalFooterFixed}>
                      <TouchableOpacity accessibilityRole="button" style={styles.primaryButton} onPress={inviaSegnalazioneManutenzione}>
                        <Text style={styles.buttonText}>{t('inviaSegnalazione', lang)}</Text>
                      </TouchableOpacity>
                    </View>
                  </View>
                </View>
              </Modal>

              {/* Dettaglio segnalazione */}
              <Modal visible={!!segnalazioneDettaglio} animationType="slide" transparent onRequestClose={() => setSegnalazioneDettaglio(null)}>
                <View style={styles.modalOverlay}>
                  <View style={styles.modalContentFixed}>
                    {s && (
                      <>
                        <View style={styles.modalHeaderFixed}>
                          <Text style={styles.modalTitle} numberOfLines={1}>{risolviNomeAula(s.aulaNome, lang)}{s.sezione ? ` (${risolviNomeSezione(s.sezione, lang)})` : ''}</Text>
                          <TouchableOpacity accessibilityRole="button" accessibilityLabel={lang === 'ar' ? 'إغلاق' : 'Chiudi'} onPress={() => setSegnalazioneDettaglio(null)}><Text style={styles.closeText}>✕</Text></TouchableOpacity>
                        </View>
                        <ScrollView style={styles.modalBodyScrollable} keyboardShouldPersistTaps="handled">
                          <View style={[styles.statoBadge, { backgroundColor: coloreStato(s.stato), marginBottom: 14 }]}>
                            <Text style={styles.statoBadgeText}>{etichettaStatoBreve(s.stato)} · {etichettaTipoGuasto(s.tipoGuasto, lang)}</Text>
                          </View>

                          <Text style={styles.label}>{t('descrizioneGuastoLabel', lang)}</Text>
                          <Text style={styles.gestioneListMeta}>{s.descrizione}</Text>
                          <Text style={[styles.gestioneListMeta, { marginTop: 8 }]}>{t('segnalatoDa', lang)}: {s.utenteNome}</Text>

                          <Text style={[styles.label, { marginTop: 16 }]}>{t('storicoTempistiche', lang)}</Text>
                          <View style={styles.storicoBlocco}>
                            <View style={styles.storicoRiga}>
                              <Text style={styles.storicoLabel}>{t('segnalatoIl', lang)}</Text>
                              <Text style={styles.storicoValore}>{formattaDataOra(s.tsSegnalazione, lang) || dataArabo(s.data, lang)}</Text>
                            </View>
                            <View style={styles.storicoRiga}>
                              <Text style={styles.storicoLabel}>{t('presoInCaricoIl', lang)}</Text>
                              <Text style={styles.storicoValore}>{s.tsPresaInCarico ? formattaDataOra(s.tsPresaInCarico, lang) : t('nonAncora', lang)}</Text>
                            </View>
                            <View style={styles.storicoRiga}>
                              <Text style={styles.storicoLabel}>{t('risoltoIl', lang)}</Text>
                              <Text style={styles.storicoValore}>{s.tsRisoluzione ? formattaDataOra(s.tsRisoluzione, lang) : t('nonAncora', lang)}</Text>
                            </View>
                          </View>

                          {canGestireManutenzione && (
                            <View style={styles.actionRow}>
                              {s.stato === 'Da risolvere' && (
                                <TouchableOpacity accessibilityRole="button" style={styles.btnApprove} onPress={() => cambiaStatoManutenzione(s.id, 'In lavorazione', s)}>
                                  <Text style={styles.btnText}>{t('segnaComeInLavorazione', lang)}</Text>
                                </TouchableOpacity>
                              )}
                              {s.stato === 'In lavorazione' && (
                                <>
                                  <TouchableOpacity accessibilityRole="button" style={styles.btnApprove} onPress={() => cambiaStatoManutenzione(s.id, 'Risolto', s)}>
                                    <Text style={styles.btnText}>{t('segnaComeRisolto', lang)}</Text>
                                  </TouchableOpacity>
                                  {isGestore && (
                                    <TouchableOpacity accessibilityRole="button" style={styles.btnReject} onPress={() => cambiaStatoManutenzione(s.id, 'Da risolvere', s)}>
                                      <Text style={styles.btnText}>{t('riportaADaRisolvere', lang)}</Text>
                                    </TouchableOpacity>
                                  )}
                                </>
                              )}
                              {s.stato === 'Risolto' && isGestore && (
                                <TouchableOpacity accessibilityRole="button" style={styles.btnReject} onPress={() => cambiaStatoManutenzione(s.id, 'Da risolvere', s)}>
                                  <Text style={styles.btnText}>{t('riportaADaRisolvere', lang)}</Text>
                                </TouchableOpacity>
                              )}
                            </View>
                          )}

                          {puoVedereDiario && (
                            <View style={styles.diarioBlocco}>
                              <Text style={[styles.label, { marginTop: 16 }]}>{t('diarioLavoro', lang)}</Text>
                              {(s.diario || []).length === 0 && (
                                <Text style={styles.infoText}>{t('diarioVuoto', lang)}</Text>
                              )}
                              {[...(s.diario || [])].sort((a, b) => (a.timestamp || '').localeCompare(b.timestamp || '')).map((voce, i) => (
                                <View key={i} style={styles.diarioVoce}>
                                  <View style={styles.diarioVoceHeader}>
                                    <Text style={styles.diarioAutore}>{voce.autore}</Text>
                                    <Text style={styles.diarioTimestamp}>{formattaDataOra(voce.timestamp, lang)}</Text>
                                  </View>
                                  <Text style={styles.diarioTesto}>{voce.testo}</Text>
                                </View>
                              ))}
                              {puoScrivereDiario && (
                                <>
                                  <TextInput accessibilityLabel={t('diarioPlaceholder', lang)}
                                    style={[styles.input, { height: 70, textAlignVertical: 'top', marginTop: 8 }]}
                                    placeholder={t('diarioPlaceholder', lang)}
                                    placeholderTextColor={colors.placeholder}
                                    value={nuovaVoceDiario}
                                    onChangeText={setNuovaVoceDiario}
                                    multiline
                                  />
                                  <TouchableOpacity accessibilityRole="button" style={styles.btnApprove} onPress={() => aggiungiVoceDiario(s.id)}>
                                    <Text style={styles.btnText}>{t('aggiungiAggiornamento', lang)}</Text>
                                  </TouchableOpacity>
                                </>
                              )}
                            </View>
                          )}
                        </ScrollView>
                      </>
                    )}
                  </View>
                </View>
              </Modal>
            </ScrollView>
          );
        })()}

        {/* ------ VISTA GESTIONE PRENOTAZIONI ------ */}
        {vistaAttiva === 'gestione' && (canApprovarePrenotazioni ? (() => {
          const prenotazioniSpecialiTutte = prenotazioniGestibili
            .filter((p) => !!p.richiedeAutorizzazioneSpeciale)
            .sort((a, b) => b.data.localeCompare(a.data));

          const attive = prenotazioniGestibili.filter((p) => p.data >= oggiStr).sort((a, b) => b.data.localeCompare(a.data));
          const meseCorrenteStr = oggiStr.substring(0, 7);
          const mesiAttivi = Array.from(new Set([meseCorrenteStr, ...attive.map((p) => p.data.substring(0, 7))])).sort();

          const selezioneAttiva = gestioneMeseSelezionato !== null ? gestioneMeseSelezionato : meseCorrenteStr;
          const [annoSel, meseSel] = selezioneAttiva.split('-').map(Number);
          const giorniNelMese = new Date(annoSel, meseSel, 0).getDate();

          const prenotazioniGiornoGestione = (giornoStr) => prenotazioniGestibili.filter((p) => p.data === giornoStr);
          const haPendenti = (giornoStr) => prenotazioniGiornoGestione(giornoStr).some((p) => p.stato === 'In attesa');
          const prenotazioniDelGiornoGestione = giornoGestioneSelezionato ? prenotazioniGiornoGestione(giornoGestioneSelezionato) : [];

          return (
            <ScrollView contentContainerStyle={styles.bodyContent}>
              <Text style={[styles.sectionHeaderTitle, { marginBottom: 16 }]}>{t('navGestione', lang)}</Text>

              {gestioneVistaSpeciali ? (
                <Pressable style={{ flex: 1 }} onPress={() => setGestioneVistaSpeciali(false)}>
                  <TouchableOpacity accessibilityRole="button" style={styles.backLinkRow} onPress={() => setGestioneVistaSpeciali(false)}>
                    <Text style={styles.backLinkText}>{isRTL ? `${t('torna', lang)} ›` : `‹ ${t('torna', lang)}`}</Text>
                  </TouchableOpacity>
                  <Text style={[styles.label, { marginBottom: 12 }]}>{t('prenotazioniSpeciali', lang)}</Text>

                  {prenotazioniSpecialiTutte.length === 0 && (
                    <Text style={styles.infoText}>{t('nessunaPrenotazione', lang)}</Text>
                  )}

                  {prenotazioniSpecialiTutte.length > 0 && (
                    <ScrollView horizontal showsHorizontalScrollIndicator={true} style={styles.tableScrollWrap}>
                      {/* minWidth:'100%' invece di un valore fisso: su schermi larghi la tabella usa
                          tutto lo spazio disponibile invece di restare bloccata a 520px. Su Android,
                          numberOfLines={undefined} fa andare il testo a capo invece di troncarlo con
                          "…" (stesso pattern già usato nella lista Utenti e in Manutenzione). */}
                      <View style={[styles.tableCard, styles.tableCardScrollable, { minWidth: '100%' }]}>
                        <View style={styles.tableHeaderRow}>
                          <Text style={[styles.tableHeaderCell, styles.tableColAula]}>{t('aula', lang)}</Text>
                          <Text style={[styles.tableHeaderCell, styles.tableColUtente]}>{t('utente', lang)}</Text>
                          <Text style={[styles.tableHeaderCell, styles.tableColTipo]}>{t('orario', lang)}</Text>
                          <Text style={[styles.tableHeaderCell, styles.tableColStato]}>{t('stato', lang)}</Text>
                          <Text style={[styles.tableHeaderCell, styles.tableColData]}>{t('data', lang)}</Text>
                        </View>
                        {prenotazioniSpecialiTutte.map((p, idx) => {
                          const coloreStatoPrenotazione = p.stato === 'Approvata' ? colors.success : p.stato === 'Rifiutata' ? colors.danger : colors.primary;
                          const etichettaStatoPrenotazione = p.stato === 'In attesa' ? t('inAttesa', lang) : p.stato === 'Approvata' ? t('approvata', lang) : p.stato === 'Rifiutata' ? t('rifiutata', lang) : p.stato;
                          return (
                            <TouchableOpacity accessibilityRole="button" key={p.id} style={[styles.tableRow, idx % 2 === 1 && styles.tableRowAlt]} onPress={() => setPrenotazioneDettaglio(p)}>
                              <Text style={[styles.tableCell, styles.tableColAula]} numberOfLines={Platform.OS === 'android' ? undefined : 1}><Text style={{ color: colors.danger }}>★ </Text>{risolviNomeAula(p.aulaNome, lang)}{p.sezione ? ` (${risolviNomeSezione(p.sezione, lang)})` : ''}</Text>
                              <Text style={[styles.tableCell, styles.tableColUtente]} numberOfLines={Platform.OS === 'android' ? undefined : 1}>{p.utenteNome}</Text>
                              <Text style={[styles.tableCell, styles.tableColTipo]} numberOfLines={Platform.OS === 'android' ? undefined : 1}>{numArabo(p.fasce.join(', '), lang)}</Text>
                              <View style={styles.tableColStato}>
                                <View style={[styles.statoBadge, { backgroundColor: coloreStatoPrenotazione }]}>
                                  <Text style={styles.statoBadgeText}>{etichettaStatoPrenotazione}</Text>
                                </View>
                              </View>
                              <Text style={[styles.tableCell, styles.tableColData]}>{dataArabo(p.data, lang)}</Text>
                            </TouchableOpacity>
                          );
                        })}
                      </View>
                    </ScrollView>
                  )}
                </Pressable>
              ) : (
                <>
                  <View style={Platform.OS === 'android' ? styles.specialiMeseRowAndroid : styles.specialiMeseRowWeb}>
                    <TouchableOpacity accessibilityRole="button" style={[styles.specialiButton, Platform.OS === 'android' ? styles.specialiButtonAndroidHalf : styles.specialiButtonWebRow]} onPress={() => setGestioneVistaSpeciali(true)}>
                      <Text style={styles.specialiButtonText}>★ {t('speciali', lang)}</Text>
                      <View style={styles.specialiButtonBadge}>
                        <Text style={styles.specialiButtonBadgeText}>{numArabo(prenotazioniSpecialiTutte.length, lang)}</Text>
                      </View>
                    </TouchableOpacity>

                    <TouchableOpacity accessibilityRole="button" style={[styles.dropdownTrigger, Platform.OS === 'android' ? styles.dropdownTriggerAndroidHalf : styles.dropdownTriggerWebRow]} onPress={() => setFiltroMeseGestioneDropdownAperto(true)}>
                      <Text style={styles.dropdownTriggerText}>{formattaMeseAnno(selezioneAttiva, lang)}</Text>
                      <Text style={styles.dropdownArrow}>▼</Text>
                    </TouchableOpacity>
                  </View>

                  <Modal visible={filtroMeseGestioneDropdownAperto} animationType="fade" transparent onRequestClose={() => setFiltroMeseGestioneDropdownAperto(false)}>
                    <TouchableOpacity style={styles.modalOverlay} activeOpacity={1} onPress={() => setFiltroMeseGestioneDropdownAperto(false)}>
                      <View style={styles.dropdownOptionsList}>
                        {mesiAttivi.map((ym) => {
                          const attivo = selezioneAttiva === ym;
                          return (
                            <TouchableOpacity accessibilityRole="button" key={ym} style={[styles.dropdownOption, attivo && styles.dropdownOptionActive]} onPress={() => { setGestioneMeseSelezionato(ym); setFiltroMeseGestioneDropdownAperto(false); }}>
                              <Text style={[styles.dropdownOptionText, attivo && styles.dropdownOptionTextActive]}>{formattaMeseAnno(ym, lang)}</Text>
                            </TouchableOpacity>
                          );
                        })}
                      </View>
                    </TouchableOpacity>
                  </Modal>

                  <View style={{ flexDirection: 'row', gap: 16, marginBottom: 16, flexWrap: 'wrap' }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                      <View style={[styles.dayLegendDot, { backgroundColor: colors.success }]} />
                      <Text style={styles.infoTextSmall}>{t('legendaNessunaAttesa', lang)}</Text>
                    </View>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                      <View style={[styles.dayLegendDot, { backgroundColor: colors.warning }]} />
                      <Text style={styles.infoTextSmall}>{t('legendaInAttesa', lang)}</Text>
                    </View>
                  </View>

                  <View style={styles.dayGrid}>
                    {Array.from({ length: giorniNelMese }, (_, i) => i + 1).map((giorno) => {
                      const giornoStr = `${selezioneAttiva}-${String(giorno).padStart(2, '0')}`;
                      const pendente = haPendenti(giornoStr);
                      return (
                        <TouchableOpacity accessibilityRole="button"
                          key={giornoStr}
                          style={[styles.dayButton, pendente ? styles.dayButtonPending : styles.dayButtonFree]}
                          onPress={() => setGiornoGestioneSelezionato(giornoStr)}
                        >
                          <Text style={[styles.dayButtonText, pendente && styles.dayButtonTextPending]}>{numArabo(giorno, lang)}</Text>
                        </TouchableOpacity>
                      );
                    })}
                  </View>
                </>
              )}

              <Modal visible={giornoGestioneSelezionato !== null} animationType="slide" transparent onRequestClose={() => setGiornoGestioneSelezionato(null)}>
                <View style={styles.modalOverlay}>
                  <View style={styles.modalContentFixed}>
                    <View style={styles.modalHeaderFixed}>
                      <Text style={styles.modalTitle}>{dataArabo((giornoGestioneSelezionato || '').split('-').reverse().join('/'), lang)}</Text>
                      <TouchableOpacity accessibilityRole="button" accessibilityLabel={lang === 'ar' ? 'إغلاق' : 'Chiudi'} onPress={() => setGiornoGestioneSelezionato(null)}><Text style={styles.closeText}>✕</Text></TouchableOpacity>
                    </View>
                    <ScrollView style={styles.modalBodyScrollable}>
                      {prenotazioniDelGiornoGestione.length === 0 && (
                        <Text style={styles.infoText}>{t('nessunaPrenotazione', lang)}</Text>
                      )}
                      {prenotazioniDelGiornoGestione.map((p) => {
                        const coloreStatoPrenotazione = p.stato === 'Approvata' ? colors.success : p.stato === 'Rifiutata' ? colors.danger : colors.primary;
                        const etichettaStatoPrenotazione = p.stato === 'In attesa' ? t('inAttesa', lang) : p.stato === 'Approvata' ? t('approvata', lang) : p.stato === 'Rifiutata' ? t('rifiutata', lang) : p.stato;
                        return (
                          <TouchableOpacity accessibilityRole="button" key={p.id} style={styles.calRow} onPress={() => setPrenotazioneDettaglio(p)}>
                            <Text style={styles.calRowText} numberOfLines={2} ellipsizeMode="tail">
                              {p.richiedeAutorizzazioneSpeciale ? <Text style={{ color: colors.danger }}>★ </Text> : null}
                              <Text style={styles.calRowAula}>{risolviNomeAula(p.aulaNome, lang)}{p.sezione ? ` (${risolviNomeSezione(p.sezione, lang)})` : ''}</Text>
                              {'  '}· {p.utenteNome} · {numArabo(p.fasce.join(', '), lang)}
                            </Text>
                            <View style={[styles.statoBadge, { backgroundColor: coloreStatoPrenotazione }]}>
                              <Text style={styles.statoBadgeText}>{etichettaStatoPrenotazione}</Text>
                            </View>
                          </TouchableOpacity>
                        );
                      })}
                    </ScrollView>
                  </View>
                </View>
              </Modal>

              <Modal visible={!!prenotazioneDettaglio} animationType="slide" transparent onRequestClose={() => setPrenotazioneDettaglio(null)}>
                <View style={styles.modalOverlay}>
                  <View style={styles.modalContentFixed}>
                    {prenotazioneDettaglio && (
                      <>
                        <View style={styles.modalHeaderFixed}>
                          <Text style={styles.modalTitle} numberOfLines={1}>{risolviNomeAula(prenotazioneDettaglio.aulaNome, lang)}{prenotazioneDettaglio.sezione ? ` (${risolviNomeSezione(prenotazioneDettaglio.sezione, lang)})` : ''}</Text>
                          <TouchableOpacity accessibilityRole="button" accessibilityLabel={lang === 'ar' ? 'إغلاق' : 'Chiudi'} onPress={() => setPrenotazioneDettaglio(null)}><Text style={styles.closeText}>✕</Text></TouchableOpacity>
                        </View>
                        <ScrollView style={styles.modalBodyScrollable} keyboardShouldPersistTaps="handled">
                          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 14 }}>
                            <View style={[styles.statoBadge, {
                              backgroundColor: prenotazioneDettaglio.stato === 'Approvata' ? colors.success : prenotazioneDettaglio.stato === 'Rifiutata' ? colors.danger : colors.primary
                            }]}>
                              <Text style={styles.statoBadgeText}>
                                {prenotazioneDettaglio.stato === 'In attesa' ? t('inAttesa', lang) : prenotazioneDettaglio.stato === 'Approvata' ? t('approvata', lang) : prenotazioneDettaglio.stato === 'Rifiutata' ? t('rifiutata', lang) : prenotazioneDettaglio.stato}
                              </Text>
                            </View>
                            {prenotazioneDettaglio.richiedeAutorizzazioneSpeciale && (
                              <View style={[styles.statoBadge, { backgroundColor: colors.danger }]}>
                                <Text style={styles.statoBadgeText}>★ {t('etichettaSpeciale', lang)}</Text>
                              </View>
                            )}
                          </View>

                          {prenotazioneDettaglio.richiedeAutorizzazioneSpeciale && (
                            <Text style={[styles.gestioneListMeta, { marginBottom: 4 }]}>
                              {prenotazioneDettaglio.motivoSpeciale === 'anticipoInsufficiente'
                                ? t('motivoSpecialeAnticipoInsufficiente', lang)
                                : t('motivoSpecialeRipetizioneOltreLimite', lang)}
                            </Text>
                          )}

                          <Text style={styles.gestioneListMeta}>{t('utente', lang)}: {prenotazioneDettaglio.utenteNome} ({prenotazioneDettaglio.utenteEmail})</Text>
                          <Text style={[styles.gestioneListMeta, { marginTop: 4 }]}>{t('data', lang)}: {dataArabo(prenotazioneDettaglio.data, lang)} | {t('ore', lang)}: {numArabo(prenotazioneDettaglio.fasce.join(', '), lang)}</Text>
                          {prenotazioneDettaglio.motivo ? <Text style={[styles.gestioneListMeta, { marginTop: 4 }]}>{t('motivo', lang)}: {prenotazioneDettaglio.motivo}</Text> : null}
                          {prenotazioneDettaglio.studenteIPI ? (
                            <Text style={[styles.gestioneListMeta, { marginTop: 4 }]}>
                              {prenotazioneDettaglio.studenteIPI === 'si' ? t('sonoStudenteIPI', lang) : t('nonSonoStudenteIPI', lang)}
                            </Text>
                          ) : null}
                          {prenotazioneDettaglio.classe ? <Text style={[styles.gestioneListMeta, { marginTop: 4 }]}>{t('classe', lang)}: {prenotazioneDettaglio.classe}</Text> : null}
                          {prenotazioneDettaglio.insegnanteRiferimento ? <Text style={[styles.gestioneListMeta, { marginTop: 4 }]}>{t('insegnanteRiferimento', lang)} {prenotazioneDettaglio.insegnanteRiferimento}</Text> : null}
                          {prenotazioneDettaglio.partecipanti && prenotazioneDettaglio.partecipanti.length > 0 && (
                            <Text style={[styles.gestioneListMeta, { marginTop: 4 }]}>{t('partecipanti', lang)}: {prenotazioneDettaglio.partecipanti.join(', ')}</Text>
                          )}

                          <View style={[styles.actionRow, { marginTop: 16 }]}>
                            {prenotazioneDettaglio.stato === 'In attesa' && puoApprovareQuesta(prenotazioneDettaglio) && (
                              <>
                                <TouchableOpacity accessibilityRole="button" style={styles.btnApprove} onPress={() => { cambiaStatoPrenotazione(prenotazioneDettaglio.id, 'Approvata', prenotazioneDettaglio.utenteEmail, prenotazioneDettaglio.aulaNome, prenotazioneDettaglio.data, prenotazioneDettaglio.fasce); setPrenotazioneDettaglio(null); }}>
                                  <Text style={styles.btnText}>{t('approva', lang)}</Text>
                                </TouchableOpacity>
                                <TouchableOpacity accessibilityRole="button" style={styles.btnReject} onPress={() => { cambiaStatoPrenotazione(prenotazioneDettaglio.id, 'Rifiutata', prenotazioneDettaglio.utenteEmail, prenotazioneDettaglio.aulaNome, prenotazioneDettaglio.data, prenotazioneDettaglio.fasce); setPrenotazioneDettaglio(null); }}>
                                  <Text style={styles.btnText}>{t('rifiuta', lang)}</Text>
                                </TouchableOpacity>
                              </>
                            )}
                            <TouchableOpacity accessibilityRole="button" style={styles.btnDelete} onPress={() => { eliminaPrenotazione(prenotazioneDettaglio.id); setPrenotazioneDettaglio(null); }}>
                              <Text style={[styles.btnText, { color: isDarkMode ? '#F8FAFC' : '#0F172A' }]}>{t('elimina', lang)}</Text>
                            </TouchableOpacity>
                            {prenotazioneDettaglio.gruppoRipetizione && (
                              <TouchableOpacity accessibilityRole="button" style={styles.btnReject} onPress={() => { eliminaGruppoPrenotazioni(prenotazioneDettaglio.gruppoRipetizione); setPrenotazioneDettaglio(null); }}>
                                <Text style={styles.btnText}>{t('eliminaBlocco', lang)}</Text>
                              </TouchableOpacity>
                            )}
                          </View>
                        </ScrollView>
                      </>
                    )}
                  </View>
                </View>
              </Modal>
            </ScrollView>
          );
        })() : <AccessoNegato />)}

        {/* ------ VISTA IMPOSTAZIONI (con menu e sottoviste) ------ */}
        {vistaAttiva === 'impostazioni' && (() => {
          const utentiFiltrati = utentiLista.filter((u) => {
            const query = cercaUtenteQuery.trim().toLowerCase();
            if (!query) return true;
            const nomeMatch = u.nome && u.nome.toLowerCase().includes(query);
            const emailMatch = u.email && u.email.toLowerCase().includes(query);
            return nomeMatch || emailMatch;
          });

          const tipiEtichette = {
            [TIPI_REGISTRO.CREAZIONE_UTENTE]: 'Creazione utente',
            [TIPI_REGISTRO.MODIFICA_RUOLO_UTENTE]: 'Modifica ruolo utente',
            [TIPI_REGISTRO.ELIMINAZIONE_UTENTE]: 'Eliminazione utente',
            [TIPI_REGISTRO.AGGIUNTA_AULA]: 'Aggiunta aula',
            [TIPI_REGISTRO.MODIFICA_AULA]: 'Modifica aula',
            [TIPI_REGISTRO.ELIMINAZIONE_AULA]: 'Eliminazione aula',
            [TIPI_REGISTRO.CREAZIONE_PRENOTAZIONE]: 'Creazione prenotazione',
            [TIPI_REGISTRO.APPROVAZIONE_PRENOTAZIONE]: 'Approvazione prenotazione',
            [TIPI_REGISTRO.RIFIUTO_PRENOTAZIONE]: 'Rifiuto prenotazione',
            [TIPI_REGISTRO.AGGIUNTA_DOMINIO]: 'Aggiunta dominio',
            [TIPI_REGISTRO.RIMOZIONE_DOMINIO]: 'Rimozione dominio',
            [TIPI_REGISTRO.CREAZIONE_SEGNALAZIONE]: 'Creazione segnalazione',
            [TIPI_REGISTRO.PRESA_IN_CARICO_SEGNALAZIONE]: 'Presa in carico segnalazione',
            [TIPI_REGISTRO.RISOLUZIONE_SEGNALAZIONE]: 'Risoluzione segnalazione',
            aula_studio_prenotazione: 'Aula Studio: prenotazione',
            aula_studio_cancellazione: 'Aula Studio: cancellazione',
            aula_studio_promozione_waitlist: 'Aula Studio: promozione da lista d\'attesa',
            aula_studio_aggiunta_manuale: 'Aula Studio: aggiunta manuale',
            aula_studio_presenza_aggiornata: 'Aula Studio: presenza aggiornata',
            aula_studio_pallino_rosso: 'Aula Studio: pallino rosso',
            aula_studio_azione_terzo_pallino: 'Aula Studio: azione al 3° pallino',
            aula_studio_modifica_config: 'Aula Studio: modifica impostazioni'
          };

          // Punto 6a: nelle sottoviste di sola lettura (senza form/modale a rischio), un tap
          // nell'area vuota della schermata equivale a premere "Torna" — scorciatoia in più,
          // il pulsante esplicito resta comunque presente.
          const VOCI_TAP_VUOTO_TORNA = ['preferenze', 'notifiche', 'registro', 'profili', 'esporta', 'blocca', 'avanzate', 'utenti'];
          const tapVuotoTornaAttivo = VOCI_TAP_VUOTO_TORNA.includes(impostazioniVista);

          return (
            <ScrollView contentContainerStyle={styles.bodyContent}>
              <Text style={[styles.sectionHeaderTitle, { marginBottom: 14 }]}>{t('navImpostazioni', lang)}</Text>

              {impostazioniVista !== 'menu' && (
                <TouchableOpacity accessibilityRole="button"
                  style={styles.backLinkRow}
                  onPress={() => {
                    if (impostazioniVista === 'auleSezione' || impostazioniVista === 'aulaStudio') {
                      setImpostazioniVista('aule');
                    } else {
                      setImpostazioniVista('menu');
                    }
                  }}
                >
                  <Text style={styles.backLinkText}>{isRTL ? `${t('torna', lang)} ›` : `‹ ${t('torna', lang)}`}</Text>
                </TouchableOpacity>
              )}

              <Pressable style={{ flex: 1 }} onPress={tapVuotoTornaAttivo ? () => setImpostazioniVista('menu') : undefined}>

              {impostazioniVista === 'menu' && (
                <>
                  <Text style={styles.settingsMenuSottotitolo}>{t('impostazioniMenuSottotitolo', lang)}</Text>

                  {/* Accordion a gruppo singolo: un solo gruppo aperto alla volta (gruppoImpostazioniAperto),
                      tutti chiusi all'apertura della pagina — vedi apriGruppoImpostazioni sotto. */}

                  {/* Gruppo: Preferenze e notifiche (sempre visibile) */}
                  <View style={styles.settingsMenuGroup}>
                    <TouchableOpacity accessibilityRole="button" style={styles.settingsMenuGroupHeader} onPress={() => apriGruppoImpostazioni('preferenze')}>
                      <Text style={styles.settingsMenuGroupTitolo}>{t('settingsGruppoPreferenze', lang)}</Text>
                      <Text style={styles.settingsMenuGroupChevron}>{gruppoImpostazioniAperto === 'preferenze' ? '⌄' : (isRTL ? '‹' : '›')}</Text>
                    </TouchableOpacity>
                    {gruppoImpostazioniAperto === 'preferenze' && (
                      <View style={[styles.settingsMenuList, styles.settingsMenuGroupContent]}>
                        <TouchableOpacity accessibilityRole="button" style={styles.settingsMenuItem} onPress={() => setImpostazioniVista('preferenze')}>
                          <View style={styles.settingsMenuItemLeft}>
                            <Text style={styles.settingsMenuItemIcon}>⚙️</Text>
                            <Text style={styles.settingsMenuItemLabel}>{t('preferenze', lang)}</Text>
                          </View>
                          <Text style={styles.settingsMenuItemChevron}>{isRTL ? '‹' : '›'}</Text>
                        </TouchableOpacity>

                        <TouchableOpacity accessibilityRole="button" style={styles.settingsMenuItem} onPress={() => setImpostazioniVista('notifiche')}>
                          <View style={styles.settingsMenuItemLeft}>
                            <Text style={styles.settingsMenuItemIcon}>🔔</Text>
                            <Text style={styles.settingsMenuItemLabel}>{t('sezioneNotifiche', lang)}</Text>
                          </View>
                          <Text style={styles.settingsMenuItemChevron}>{isRTL ? '‹' : '›'}</Text>
                        </TouchableOpacity>
                      </View>
                    )}
                  </View>

                  {/* Gruppo: Configurazione guidata (wizard) */}
                  {(canGestireClassi || canGestireAule || canGestireAulaStudio) && (
                    <View style={styles.settingsMenuGroup}>
                      <TouchableOpacity accessibilityRole="button" style={styles.settingsMenuGroupHeader} onPress={() => apriGruppoImpostazioni('wizard')}>
                        <Text style={styles.settingsMenuGroupTitolo}>{t('wizardConfigVoceMenu', lang)}</Text>
                        <Text style={styles.settingsMenuGroupChevron}>{gruppoImpostazioniAperto === 'wizard' ? '⌄' : (isRTL ? '‹' : '›')}</Text>
                      </TouchableOpacity>
                      {gruppoImpostazioniAperto === 'wizard' && (
                        <View style={[styles.settingsMenuList, styles.settingsMenuGroupContent]}>
                          <TouchableOpacity accessibilityRole="button" style={styles.settingsMenuItem} onPress={() => setImpostazioniVista('wizardConfigurazione')}>
                            <View style={styles.settingsMenuItemLeft}>
                              <Text style={styles.settingsMenuItemIcon}>🧭</Text>
                              <Text style={styles.settingsMenuItemLabel}>{t('wizardConfigVoceMenu', lang)}</Text>
                            </View>
                            <Text style={styles.settingsMenuItemChevron}>{isRTL ? '‹' : '›'}</Text>
                          </TouchableOpacity>
                        </View>
                      )}
                    </View>
                  )}

                  {/* Gruppo: Manuali e guide — guida interattiva (per tutti) + gestione/upload manuali
                      amministrativi IT/AR (solo gestore/segreteria/direzione), un solo titolo per entrambi
                      — spostato dalla barra in alto qui, dentro Impostazioni */}
                  <View style={styles.settingsMenuGroup}>
                    <TouchableOpacity accessibilityRole="button" style={styles.settingsMenuGroupHeader} onPress={() => apriGruppoImpostazioni('manuali')}>
                      <Text style={styles.settingsMenuGroupTitolo}>{t('manualiSceltaTitolo', lang)}</Text>
                      <Text style={styles.settingsMenuGroupChevron}>{gruppoImpostazioniAperto === 'manuali' ? '⌄' : (isRTL ? '‹' : '›')}</Text>
                    </TouchableOpacity>
                    {gruppoImpostazioniAperto === 'manuali' && (
                      <View style={[styles.settingsMenuList, styles.settingsMenuGroupContent]}>
                        <TouchableOpacity accessibilityRole="button" style={styles.settingsMenuItem} onPress={() => setShowManualiChoice(true)}>
                          <View style={styles.settingsMenuItemLeft}>
                            <Text style={styles.settingsMenuItemIcon}>🧭</Text>
                            <Text style={styles.settingsMenuItemLabel}>{t('manualiSceltaTitolo', lang)}</Text>
                          </View>
                          <Text style={styles.settingsMenuItemChevron}>{isRTL ? '‹' : '›'}</Text>
                        </TouchableOpacity>

                        {canGestireManuali && (
                          <TouchableOpacity accessibilityRole="button" style={styles.settingsMenuItem} onPress={() => setImpostazioniVista('manuali')}>
                            <View style={styles.settingsMenuItemLeft}>
                              <Text style={styles.settingsMenuItemIcon}>📖</Text>
                              <Text style={styles.settingsMenuItemLabel}>{t('menuManuali', lang)}</Text>
                            </View>
                            <Text style={styles.settingsMenuItemChevron}>{isRTL ? '‹' : '›'}</Text>
                          </TouchableOpacity>
                        )}
                      </View>
                    )}
                  </View>

                  {/* Gruppo: Utenti e permessi */}
                  {(canGestireUtenti || canGestireDominiEmail || canConfermareInsegnanti || userRole === 'gestore') && (
                    <View style={styles.settingsMenuGroup}>
                      <TouchableOpacity accessibilityRole="button" style={styles.settingsMenuGroupHeader} onPress={() => apriGruppoImpostazioni('utenti')}>
                        <Text style={styles.settingsMenuGroupTitolo}>{t('settingsGruppoUtenti', lang)}</Text>
                        <Text style={styles.settingsMenuGroupChevron}>{gruppoImpostazioniAperto === 'utenti' ? '⌄' : (isRTL ? '‹' : '›')}</Text>
                      </TouchableOpacity>
                      {gruppoImpostazioniAperto === 'utenti' && (
                        <View style={[styles.settingsMenuList, styles.settingsMenuGroupContent]}>
                          {canGestireUtenti && (
                            <TouchableOpacity accessibilityRole="button" style={styles.settingsMenuItem} onPress={() => setImpostazioniVista('utenti')}>
                              <View style={styles.settingsMenuItemLeft}>
                                <Text style={styles.settingsMenuItemIcon}>👥</Text>
                                <Text style={styles.settingsMenuItemLabel}>{t('listaAggiuntaUtenti', lang)}</Text>
                              </View>
                              <Text style={styles.settingsMenuItemChevron}>{isRTL ? '‹' : '›'}</Text>
                            </TouchableOpacity>
                          )}

                          {canConfermareInsegnanti && (
                            <TouchableOpacity accessibilityRole="button" style={styles.settingsMenuItem} onPress={() => setImpostazioniVista('richiesteInsegnanti')}>
                              <View style={styles.settingsMenuItemLeft}>
                                <Text style={styles.settingsMenuItemIcon}>🧑‍🏫</Text>
                                <Text style={styles.settingsMenuItemLabel}>
                                  {lang === 'ar' ? 'طلبات المعلمين' : 'Richieste insegnanti'}
                                  {richiesteInsegnanteInAttesa.length > 0 ? ` (${numArabo(String(richiesteInsegnanteInAttesa.length), lang)})` : ''}
                                </Text>
                              </View>
                              <Text style={styles.settingsMenuItemChevron}>{isRTL ? '‹' : '›'}</Text>
                            </TouchableOpacity>
                          )}

                          {canGestireDominiEmail && (
                            <TouchableOpacity accessibilityRole="button" style={styles.settingsMenuItem} onPress={() => setImpostazioniVista('domini')}>
                              <View style={styles.settingsMenuItemLeft}>
                                <Text style={styles.settingsMenuItemIcon}>🌐</Text>
                                <Text style={styles.settingsMenuItemLabel}>{t('permessiDomini', lang)}</Text>
                              </View>
                              <Text style={styles.settingsMenuItemChevron}>{isRTL ? '‹' : '›'}</Text>
                            </TouchableOpacity>
                          )}

                          {userRole === 'gestore' && (
                            <TouchableOpacity accessibilityRole="button" style={styles.settingsMenuItem} onPress={() => setImpostazioniVista('avanzate')}>
                              <View style={styles.settingsMenuItemLeft}>
                                <Text style={styles.settingsMenuItemIcon}>🔧</Text>
                                <Text style={styles.settingsMenuItemLabel}>{t('impostazioniAvanzate', lang)}</Text>
                              </View>
                              <Text style={styles.settingsMenuItemChevron}>{isRTL ? '‹' : '›'}</Text>
                            </TouchableOpacity>
                          )}
                        </View>
                      )}
                    </View>
                  )}

                  {/* Gruppo: Classi e aule */}
                  {(canGestireClassi || canGestireAule) && (
                    <View style={styles.settingsMenuGroup}>
                      <TouchableOpacity accessibilityRole="button" style={styles.settingsMenuGroupHeader} onPress={() => apriGruppoImpostazioni('classiAule')}>
                        <Text style={styles.settingsMenuGroupTitolo}>{t('settingsGruppoClassiAule', lang)}</Text>
                        <Text style={styles.settingsMenuGroupChevron}>{gruppoImpostazioniAperto === 'classiAule' ? '⌄' : (isRTL ? '‹' : '›')}</Text>
                      </TouchableOpacity>
                      {gruppoImpostazioniAperto === 'classiAule' && (
                        <View style={[styles.settingsMenuList, styles.settingsMenuGroupContent]}>
                          {canGestireClassi && (
                            <TouchableOpacity accessibilityRole="button" style={styles.settingsMenuItem} onPress={() => setImpostazioniVista('classi')}>
                              <View style={styles.settingsMenuItemLeft}>
                                <Text style={styles.settingsMenuItemIcon}>📚</Text>
                                <Text style={styles.settingsMenuItemLabel}>{t('classi', lang)}</Text>
                              </View>
                              <Text style={styles.settingsMenuItemChevron}>{isRTL ? '‹' : '›'}</Text>
                            </TouchableOpacity>
                          )}

                          {canGestireAule && (
                            <TouchableOpacity accessibilityRole="button" style={styles.settingsMenuItem} onPress={() => setImpostazioniVista('aule')}>
                              <View style={styles.settingsMenuItemLeft}>
                                <Text style={styles.settingsMenuItemIcon}>🏫</Text>
                                <Text style={styles.settingsMenuItemLabel}>{lang === 'ar' ? 'القاعات' : 'Aule'}</Text>
                              </View>
                              <Text style={styles.settingsMenuItemChevron}>{isRTL ? '‹' : '›'}</Text>
                            </TouchableOpacity>
                          )}
                        </View>
                      )}
                    </View>
                  )}

                  {/* Gruppo: Sicurezza e dati — blocco utenti, reset, esportazioni, registro attività */}
                  {(canGestireUtenti || canResettareDati || canEsportareUtentiPrenotazioni || canEsportarePrenotazioniSegnalazioni || canGestireAulaStudio || canVedereRegistroAttivita) && (
                    <View style={styles.settingsMenuGroup}>
                      <TouchableOpacity accessibilityRole="button" style={styles.settingsMenuGroupHeader} onPress={() => apriGruppoImpostazioni('sicurezza')}>
                        <Text style={styles.settingsMenuGroupTitolo}>{t('settingsGruppoSicurezza', lang)}</Text>
                        <Text style={styles.settingsMenuGroupChevron}>{gruppoImpostazioniAperto === 'sicurezza' ? '⌄' : (isRTL ? '‹' : '›')}</Text>
                      </TouchableOpacity>
                      {gruppoImpostazioniAperto === 'sicurezza' && (
                        <View style={[styles.settingsMenuList, styles.settingsMenuGroupContent]}>
                          {canResettareDati && (
                            <TouchableOpacity accessibilityRole="button" style={styles.settingsMenuItem} onPress={() => setImpostazioniVista('reset')}>
                              <View style={styles.settingsMenuItemLeft}>
                                <Text style={styles.settingsMenuItemIcon}>🗑️</Text>
                                <Text style={styles.settingsMenuItemLabel}>{t('areaResetGestore', lang)}</Text>
                              </View>
                              <Text style={styles.settingsMenuItemChevron}>{isRTL ? '‹' : '›'}</Text>
                            </TouchableOpacity>
                          )}

                          {canGestireUtenti && (
                            <TouchableOpacity accessibilityRole="button" style={styles.settingsMenuItem} onPress={() => setImpostazioniVista('blocca')}>
                              <View style={styles.settingsMenuItemLeft}>
                                <Text style={styles.settingsMenuItemIcon}>🚫</Text>
                                <Text style={styles.settingsMenuItemLabel}>{t('areaBloccaGestore', lang)}</Text>
                              </View>
                              <Text style={styles.settingsMenuItemChevron}>{isRTL ? '‹' : '›'}</Text>
                            </TouchableOpacity>
                          )}

                          {(canEsportareUtentiPrenotazioni || canEsportarePrenotazioniSegnalazioni || canGestireAulaStudio) && (
                            <TouchableOpacity accessibilityRole="button" style={styles.settingsMenuItem} onPress={() => setImpostazioniVista('esporta')}>
                              <View style={styles.settingsMenuItemLeft}>
                                <Text style={styles.settingsMenuItemIcon}>📤</Text>
                                <Text style={styles.settingsMenuItemLabel}>{t('areaEsportaGestore', lang)}</Text>
                              </View>
                              <Text style={styles.settingsMenuItemChevron}>{isRTL ? '‹' : '›'}</Text>
                            </TouchableOpacity>
                          )}

                          {canVedereRegistroAttivita && (
                            <TouchableOpacity accessibilityRole="button" style={styles.settingsMenuItem} onPress={() => { setImpostazioniVista('registro'); caricaRegistroAttivita(); }}>
                              <View style={styles.settingsMenuItemLeft}>
                                <Text style={styles.settingsMenuItemIcon}>📋</Text>
                                <Text style={styles.settingsMenuItemLabel}>{t('registroAttivita', lang)}</Text>
                              </View>
                              <Text style={styles.settingsMenuItemChevron}>{isRTL ? '‹' : '›'}</Text>
                            </TouchableOpacity>
                          )}
                        </View>
                      )}
                    </View>
                  )}

                  {/* Gruppo: Profili */}
                  {canVedereProfili && (
                    <View style={styles.settingsMenuGroup}>
                      <TouchableOpacity accessibilityRole="button" style={styles.settingsMenuGroupHeader} onPress={() => apriGruppoImpostazioni('profili')}>
                        <Text style={styles.settingsMenuGroupTitolo}>{t('profili', lang)}</Text>
                        <Text style={styles.settingsMenuGroupChevron}>{gruppoImpostazioniAperto === 'profili' ? '⌄' : (isRTL ? '‹' : '›')}</Text>
                      </TouchableOpacity>
                      {gruppoImpostazioniAperto === 'profili' && (
                        <View style={[styles.settingsMenuList, styles.settingsMenuGroupContent]}>
                          <TouchableOpacity accessibilityRole="button" style={styles.settingsMenuItem} onPress={() => { setImpostazioniVista('profili'); }}>
                            <View style={styles.settingsMenuItemLeft}>
                              <Text style={styles.settingsMenuItemIcon}>📋</Text>
                              <Text style={styles.settingsMenuItemLabel}>{t('profili', lang)}</Text>
                            </View>
                            <Text style={styles.settingsMenuItemChevron}>{isRTL ? '‹' : '›'}</Text>
                          </TouchableOpacity>
                        </View>
                      )}
                    </View>
                  )}
                </>
              )}

              {/* Sottovista: Aule — menù con le 4 sezioni Home + Aula Studio (sostituisce il pulsante "✎ Modifica" della Home). */}
              {impostazioniVista === 'aule' && canGestireAule && (
                <>
                  <Text style={styles.settingsMenuSottotitolo}>
                    {lang === 'ar' ? 'إدارة الأقسام والقاعات المعروضة في الصفحة الرئيسية.' : 'Gestisci le sezioni e le aule mostrate nella Home.'}
                  </Text>
                  <View style={styles.settingsMenuList}>
                    {sezioniLista.map((sez, idx) => {
                      const isAulaStudio = sez.speciale === 'aulaStudio';
                      return (
                        <View key={sez.id} style={[styles.settingsMenuItem, { flexDirection: 'column', alignItems: 'stretch', gap: 10 }]}>
                          <TouchableOpacity accessibilityRole="button"
                            style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}
                            onPress={() => {
                              if (isAulaStudio) {
                                setImpostazioniVista('aulaStudio');
                              } else {
                                setSezioneSelezionata(sez.nome);
                                setImpostazioniVista('auleSezione');
                              }
                            }}
                          >
                            <View style={styles.settingsMenuItemLeft}>
                              <Text style={styles.settingsMenuItemIcon}>{isAulaStudio ? '📖' : '🏫'}</Text>
                              <Text style={styles.settingsMenuItemLabel}>{risolviNomeSezione(sez.nome, lang)}{(sez.chiave || isAulaStudio) ? ' 🔒' : ''}</Text>
                            </View>
                            <Text style={styles.settingsMenuItemChevron}>{isRTL ? '‹' : '›'}</Text>
                          </TouchableOpacity>
                          <View style={{ flexDirection: 'row', gap: 4, alignItems: 'center', flexWrap: 'wrap' }}>
                            <TouchableOpacity accessibilityRole="button" accessibilityLabel={lang === 'ar' ? 'نقل لأعلى' : 'Sposta su'} style={styles.smallMoveBtn} onPress={() => spostaSezione(idx, 'su')} disabled={idx === 0}>
                              <Text style={[styles.btnText, { color: isDarkMode ? '#F8FAFC' : '#0F172A' }]}>▲</Text>
                            </TouchableOpacity>
                            <TouchableOpacity accessibilityRole="button" accessibilityLabel={lang === 'ar' ? 'نقل لأسفل' : 'Sposta giù'} style={styles.smallMoveBtn} onPress={() => spostaSezione(idx, 'giu')} disabled={idx === sezioniLista.length - 1}>
                              <Text style={[styles.btnText, { color: isDarkMode ? '#F8FAFC' : '#0F172A' }]}>▼</Text>
                            </TouchableOpacity>
                            <TouchableOpacity accessibilityRole="button" style={styles.smallEditBtn} onPress={() => apriModificaSezione(sez)}>
                              <Text style={[styles.btnText, { color: isDarkMode ? '#F8FAFC' : '#0F172A' }]}>{t('modifica', lang)}</Text>
                            </TouchableOpacity>
                            {(() => {
                              const sospesa = isAulaStudio ? (!aulaStudioPrenotazioniAttive.medie && !aulaStudioPrenotazioniAttive.ipi) : sez.sospesa === true;
                              return (
                                <TouchableOpacity accessibilityRole="button"
                                  style={[styles.smallMoveBtn, sospesa && { backgroundColor: colors.danger }]}
                                  onPress={() => (isAulaStudio ? impostaSospensioneAulaStudio(!sospesa) : impostaSospensione('sezioni', sez.id, sez.nome, !sospesa))}
                                >
                                  <Text style={[styles.btnText, { color: sospesa ? colors.testoSuStato : (isDarkMode ? '#F8FAFC' : '#0F172A') }]}>
                                    {sospesa ? `⏸ ${t('riattivaPrenotazioni', lang)}` : t('sospendiPrenotazioni', lang)}
                                  </Text>
                                </TouchableOpacity>
                              );
                            })()}
                            {([
                              ['nascostaStudenti', lang === 'ar' ? 'الطلاب' : 'Studenti'],
                              ['nascostaInsegnanti', lang === 'ar' ? 'المعلمون' : 'Insegnanti'],
                            ] as const).map(([campo, etichetta]) => {
                              const nascosta = sez[campo] === true;
                              return (
                                <TouchableOpacity accessibilityRole="button"
                                  key={campo}
                                  style={[styles.smallMoveBtn, nascosta && { backgroundColor: colors.danger }]}
                                  onPress={() => impostaVisibilitaSezione(sez, campo, !nascosta)}
                                >
                                  <Text style={[styles.btnText, { color: nascosta ? colors.testoSuStato : (isDarkMode ? '#F8FAFC' : '#0F172A') }]}>
                                    {nascosta
                                      ? `🚫 ${etichetta}: ${lang === 'ar' ? 'مخفية' : 'nascosta'}`
                                      : `👁 ${etichetta}: ${lang === 'ar' ? 'ظاهرة' : 'la vedono'}`}
                                  </Text>
                                </TouchableOpacity>
                              );
                            })}
                            {!isAulaStudio && !sez.chiave && (
                              <TouchableOpacity accessibilityRole="button" style={styles.smallDeleteBtn} onPress={() => eliminaSezione(sez.id)}>
                                <Text style={styles.btnText}>{t('elimina', lang)}</Text>
                              </TouchableOpacity>
                            )}
                          </View>
                        </View>
                      );
                    })}
                  </View>
                  <TouchableOpacity accessibilityRole="button" style={[styles.addButton, { marginTop: 14, alignSelf: isRTL ? 'flex-end' : 'flex-start' }]} onPress={() => setModalNuovaSezione(true)}>
                    <Text style={styles.addButtonText}>{t('aggiungiSezione', lang)}</Text>
                  </TouchableOpacity>
                </>
              )}

              {/* Sottovista: Aule di una sezione (raggiunta da Impostazioni → Aule → una delle 4 sezioni). */}
              {impostazioniVista === 'auleSezione' && canGestireAule && sezioneSelezionata && (
                <View>
                  <View style={styles.sectionTitleRow}>
                    <Text style={styles.sectionHeaderTitle}>{risolviNomeSezione(sezioneSelezionata, lang)}</Text>
                  </View>
                  {auleClassi.some((a) => a.sezione === sezioneSelezionata) && (
                    <Text style={[styles.infoTextSmall, { marginBottom: 10 }]}>{t('classiGestiteDaImpostazioni', lang)}</Text>
                  )}
                  {aule.filter((a) => a.sezione === sezioneSelezionata).sort((a, b) => (a.ordine ?? 0) - (b.ordine ?? 0)).map((aula, idx, arr) => (
                    <View key={aula.id} style={styles.aulaCard}>
                      <View>
                        <Text style={styles.aulaTitle}>{risolviNomeAula(aula.nome, lang)}</Text>
                        <Text style={styles.aulaDesc}>{t('capienza', lang)}: {numArabo(aula.capienza, lang)}</Text>
                      </View>
                      <View style={{ flexDirection: 'row', gap: 6, alignItems: 'center', flexWrap: 'wrap' }}>
                        <TouchableOpacity accessibilityRole="button" accessibilityLabel={lang === 'ar' ? 'نقل لأعلى' : 'Sposta su'} style={styles.smallMoveBtn} onPress={() => spostaAula(aula.id, 'su')} disabled={idx === 0}>
                          <Text style={[styles.btnText, { color: isDarkMode ? '#F8FAFC' : '#0F172A' }]}>▲</Text>
                        </TouchableOpacity>
                        <TouchableOpacity accessibilityRole="button" accessibilityLabel={lang === 'ar' ? 'نقل لأسفل' : 'Sposta giù'} style={styles.smallMoveBtn} onPress={() => spostaAula(aula.id, 'giu')} disabled={idx === arr.length - 1}>
                          <Text style={[styles.btnText, { color: isDarkMode ? '#F8FAFC' : '#0F172A' }]}>▼</Text>
                        </TouchableOpacity>
                        <TouchableOpacity accessibilityRole="button" style={styles.smallEditBtn} onPress={() => apriModificaAula(aula)}>
                          <Text style={[styles.btnText, { color: isDarkMode ? '#F8FAFC' : '#0F172A' }]}>{t('modifica', lang)}</Text>
                        </TouchableOpacity>
                        <TouchableOpacity accessibilityRole="button" style={styles.smallMoveBtn} onPress={() => apriBloccaAula(aula)}>
                          <Text style={[styles.btnText, { color: isDarkMode ? '#F8FAFC' : '#0F172A' }]}>{t('bloccaAula', lang)}</Text>
                        </TouchableOpacity>
                        <TouchableOpacity accessibilityRole="button"
                          style={[styles.smallMoveBtn, aula.sospesa === true && { backgroundColor: colors.danger }]}
                          onPress={() => impostaSospensione('aule', aula.id, aula.nome, aula.sospesa !== true)}
                        >
                          <Text style={[styles.btnText, { color: aula.sospesa === true ? colors.testoSuStato : (isDarkMode ? '#F8FAFC' : '#0F172A') }]}>
                            {aula.sospesa === true ? `⏸ ${t('riattivaPrenotazioni', lang)}` : t('sospendiPrenotazioni', lang)}
                          </Text>
                        </TouchableOpacity>
                        <TouchableOpacity accessibilityRole="button" style={styles.smallDeleteBtn} onPress={() => eliminaAula(aula.id)}>
                          <Text style={styles.btnText}>{t('elimina', lang)}</Text>
                        </TouchableOpacity>
                      </View>
                    </View>
                  ))}
                  {auleClassi.filter((a) => a.sezione === sezioneSelezionata).map((aula) => (
                    <View key={aula.id} style={styles.aulaCard}>
                      <View>
                        <Text style={styles.aulaTitle}>{risolviNomeAula(aula.nome, lang)}</Text>
                        <Text style={styles.aulaDesc}>{t('classiVoce', lang)}</Text>
                      </View>
                      <View style={{ flexDirection: 'row', gap: 6, alignItems: 'center', flexWrap: 'wrap' }}>
                        <TouchableOpacity accessibilityRole="button" style={styles.smallMoveBtn} onPress={() => apriBloccaAula(aula)}>
                          <Text style={[styles.btnText, { color: isDarkMode ? '#F8FAFC' : '#0F172A' }]}>{t('bloccaAula', lang)}</Text>
                        </TouchableOpacity>
                        <TouchableOpacity accessibilityRole="button"
                          style={[styles.smallMoveBtn, aula.sospesa === true && { backgroundColor: colors.danger }]}
                          onPress={() => impostaSospensione('classi', aula.classeId, aula.nome, aula.sospesa !== true)}
                        >
                          <Text style={[styles.btnText, { color: aula.sospesa === true ? colors.testoSuStato : (isDarkMode ? '#F8FAFC' : '#0F172A') }]}>
                            {aula.sospesa === true ? `⏸ ${t('riattivaPrenotazioni', lang)}` : t('sospendiPrenotazioni', lang)}
                          </Text>
                        </TouchableOpacity>
                      </View>
                    </View>
                  ))}
                  <TouchableOpacity accessibilityRole="button" style={[styles.addButton, { alignSelf: isRTL ? 'flex-end' : 'flex-start', marginTop: 4 }]} onPress={apriNuovaAula}>
                    <Text style={styles.addButtonText}>{t('aggiungiAula', lang)}</Text>
                  </TouchableOpacity>
                </View>
              )}

              {/* Sottovista: Wizard di configurazione iniziale (Classi → Aule → Fasce → Ferie) */}
              {impostazioniVista === 'wizardConfigurazione' && (canGestireClassi || canGestireAule || canGestireAulaStudio) && (
                <ConfigWizard
                  db={db}
                  lang={lang as any}
                  isRTL={isRTL}
                  colors={colors as any}
                  t={t}
                  mostraAlert={mostraAlert}
                  registraAttivita={registraAttivita}
                  canGestireClassi={canGestireClassi}
                  canGestireAule={canGestireAule}
                  canGestireAulaStudio={canGestireAulaStudio}
                  userRole={userRole}
                  classiLista={classiLista}
                  aule={aule}
                  sezioniLista={sezioniLista}
                  onRicaricaDatiGenerali={() => {}}
                  onChiudi={() => setImpostazioniVista('menu')}
                />
              )}

              {/* Sottovista: Impostazioni Aula Studio */}
              {impostazioniVista === 'aulaStudio' && canGestireAulaStudio && (
                <AulaStudioImpostazioni
                  db={db}
                  user={user}
                  userName={userName}
                  userRole={userRole}
                  lang={lang as any}
                  isRTL={isRTL}
                  colors={colors as any}
                  t={t}
                  mostraAlert={mostraAlert}
                  canGestireAulaStudio={canGestireAulaStudio}
                  registraAttivita={registraAttivita}
                  inviaNotificaConPreferenza={inviaNotificaConPreferenza}
                  scriviECondividiExcel={scriviECondividiExcel}
                  classiLista={classiLista}
                  profiloAulaStudio={profiloAulaStudio}
                  onProfiloAulaStudioSalvato={() => {}}
                  gestoriAulaStudio={gestoriAulaStudio}
                />
              )}

              {/* Sottovista: Preferenze */}
              {impostazioniVista === 'preferenze' && (
                <View style={[styles.settingsCard, styles.settingsCardNarrow]}>
                  <Text style={styles.settingsCardTitle}>{t('preferenze', lang)}</Text>
                  <Text style={[styles.label, { marginBottom: 8, marginTop: 0 }]}>{t('aspetto', lang)}</Text>
                  <TouchableOpacity accessibilityRole="button" style={styles.checkboxRow} onPress={cambiaTema}>
                    <View style={[styles.checkboxBox, isDarkMode && styles.checkboxBoxChecked]}>
                      {isDarkMode && <Text style={styles.checkboxCheckmark}>✓</Text>}
                    </View>
                    <Text style={styles.checkboxLabel}>{isDarkMode ? `🌙 ${t('modalitaScuraAttiva', lang)}` : `☀️ ${t('modalitaChiaraAttiva', lang)}`}</Text>
                  </TouchableOpacity>

                  <Text style={[styles.label, { marginTop: 14, marginBottom: 8 }]}>{t('lingua', lang)}</Text>
                  <View style={{ flexDirection: 'row', gap: 8 }}>
                    <TouchableOpacity accessibilityRole="button" style={[styles.tabButton, lang === 'it' && styles.tabButtonActive]} onPress={() => setLang('it')}>
                      <Text style={[styles.tabButtonText, lang === 'it' && styles.tabButtonTextActive]}>Italiano</Text>
                    </TouchableOpacity>
                    <TouchableOpacity accessibilityRole="button" style={[styles.tabButton, lang === 'ar' && styles.tabButtonActive]} onPress={() => setLang('ar')}>
                      <Text style={[styles.tabButtonText, lang === 'ar' && styles.tabButtonTextActive]}>العربية</Text>
                    </TouchableOpacity>
                  </View>

                  {Platform.OS !== 'web' && (
                    <>
                      <Text style={[styles.label, { marginTop: 14, marginBottom: 8 }]}>{t('sbloccoImpronta', lang)}</Text>
                      <TouchableOpacity accessibilityRole="button" style={styles.checkboxRow} onPress={toggleBiometrico}>
                        <View style={[styles.checkboxBox, biometricoAttivo && styles.checkboxBoxChecked]}>
                          {biometricoAttivo && <Text style={styles.checkboxCheckmark}>✓</Text>}
                        </View>
                        <Text style={styles.checkboxLabel}>👆 {t('sbloccoImpronta', lang)}</Text>
                      </TouchableOpacity>
                      <Text style={{ color: colors.textMuted, fontSize: 12, marginTop: 4 }}>{t('sbloccoImprontaSpiegazione', lang)}</Text>
                    </>
                  )}
                </View>
              )}

              {/* Sottovista: Notifiche */}
              {impostazioniVista === 'notifiche' && (() => {
                const categorieNotifiche = getCategorieVisibili(userRole, lang);
                const categoriePrenotazione = categorieNotifiche.filter((cat) =>
                  cat.key === CATEGORIE_NOTIFICHE.ESITO_PRENOTAZIONE || cat.key === CATEGORIE_NOTIFICHE.NUOVA_PRENOTAZIONE
                );
                const categorieManutenzione = categorieNotifiche.filter((cat) =>
                  cat.key === CATEGORIE_NOTIFICHE.NUOVA_SEGNALAZIONE || cat.key === CATEGORIE_NOTIFICHE.INIZIO_LAVORO || cat.key === CATEGORIE_NOTIFICHE.FINE_LAVORO
                );
                const categorieAulaStudio = categorieNotifiche.filter((cat) =>
                  cat.key === CATEGORIE_NOTIFICHE.RICHIESTA_TURNO_AULA_STUDIO || cat.key === CATEGORIE_NOTIFICHE.ESITO_TURNO_AULA_STUDIO
                );
                return (
                  <View style={[styles.settingsCard, styles.settingsCardNarrow]}>
                    <Text style={styles.settingsCardTitle}>{t('sezioneNotifiche', lang)}</Text>

                    {categoriePrenotazione.length > 0 && (
                      <>
                        <Text style={styles.notificheGruppoTitolo}>{t('gruppoNotifichePrenotazione', lang)}</Text>
                        {categoriePrenotazione.map((cat) => (
                          <View key={cat.key}>
                            <TouchableOpacity accessibilityRole="button" style={styles.checkboxRow} onPress={() => toggleNotifica(cat.key)}>
                              <View style={[styles.checkboxBox, notifichePrefs[cat.key] && styles.checkboxBoxChecked]}>
                                {notifichePrefs[cat.key] && <Text style={styles.checkboxCheckmark}>✓</Text>}
                              </View>
                              <Text style={styles.checkboxLabel}>{cat.label}</Text>
                            </TouchableOpacity>
                          </View>
                        ))}
                      </>
                    )}

                    {categorieManutenzione.length > 0 && (
                      <>
                        <Text style={styles.notificheGruppoTitolo}>{t('gruppoNotificheManutenzione', lang)}</Text>
                        {categorieManutenzione.map((cat) => (
                          <View key={cat.key}>
                            <TouchableOpacity accessibilityRole="button" style={styles.checkboxRow} onPress={() => toggleNotifica(cat.key)}>
                              <View style={[styles.checkboxBox, notifichePrefs[cat.key] && styles.checkboxBoxChecked]}>
                                {notifichePrefs[cat.key] && <Text style={styles.checkboxCheckmark}>✓</Text>}
                              </View>
                              <Text style={styles.checkboxLabel}>{cat.label}</Text>
                            </TouchableOpacity>
                          </View>
                        ))}
                      </>
                    )}

                    {categorieAulaStudio.length > 0 && (
                      <>
                        <Text style={styles.notificheGruppoTitolo}>{t('gruppoNotificheAulaStudio', lang)}</Text>
                        {categorieAulaStudio.map((cat) => (
                          <View key={cat.key}>
                            <TouchableOpacity accessibilityRole="button" style={styles.checkboxRow} onPress={() => toggleNotifica(cat.key)}>
                              <View style={[styles.checkboxBox, notifichePrefs[cat.key] && styles.checkboxBoxChecked]}>
                                {notifichePrefs[cat.key] && <Text style={styles.checkboxCheckmark}>✓</Text>}
                              </View>
                              <Text style={styles.checkboxLabel}>{cat.label}</Text>
                            </TouchableOpacity>
                          </View>
                        ))}
                      </>
                    )}

                    <Text style={{ color: colors.textMuted, fontSize: 12, marginTop: 8 }}>
                      {lang === 'ar' ? 'سيتم تطبيق التفضيلات على جميع أجهزتك' : 'Le preferenze saranno applicate su tutti i tuoi dispositivi'}
                    </Text>
                  </View>
                );
              })()}

              {/* Sottovista: Utenti */}
              {impostazioniVista === 'utenti' && canGestireUtenti && (
                <View style={styles.settingsCard}>
                  <Text style={styles.settingsCardTitle}>{t('listaAggiuntaUtenti', lang)}</Text>
                  <TextInput accessibilityLabel={t('cercaUtente', lang)}
                    style={[styles.input, { marginBottom: 16 }]}
                    placeholder={t('cercaUtente', lang)}
                    placeholderTextColor={colors.placeholder}
                    value={cercaUtenteQuery}
                    onChangeText={setCercaUtenteQuery}
                  />

                  <TouchableOpacity accessibilityRole="button" style={[styles.addButton, { alignSelf: 'flex-start', marginBottom: 16 }]} onPress={() => { setNuovoUtenteRuolo('utente'); setNuovoRuoloPersonalizzatoAttivo(false); setModalAggiungiUtente(true); }}>
                    <Text style={styles.addButtonText}>{t('aggiungiUtente', lang)}</Text>
                  </TouchableOpacity>

                  <Text style={[styles.infoTextSmall, { marginBottom: 6 }]}>{t('notaEliminaUtenteLista', lang)}</Text>
                  <Text style={[styles.infoTextSmall, { marginBottom: 14, fontStyle: 'italic' }]}>{t('toccaRigaUtente', lang)}</Text>

                  {utentiFiltrati.length === 0 ? (
                    <Text style={{ color: colors.textMuted, fontSize: 13 }}>{t('nessunUtenteTrovatoBlocco', lang)}</Text>
                  ) : (
                    <ScrollView horizontal={Platform.OS !== 'android'} showsHorizontalScrollIndicator={true} style={styles.tableScrollWrap}>
                      <View style={[styles.tableCard, styles.tableCardScrollable, { minWidth: '100%' }]}>
                        <View style={styles.tableHeaderRow}>
                          <Text style={[styles.tableHeaderCell, styles.utentiColNome]}>{t('nome', lang)}</Text>
                          <Text style={[styles.tableHeaderCell, styles.utentiColEmail]}>{t('email', lang)}</Text>
                          {Platform.OS !== 'android' && (
                            <Text style={[styles.tableHeaderCell, styles.utentiColStato]}>{t('colonnaStatoEmail', lang)}</Text>
                          )}
                        </View>
                        {utentiFiltrati.map((u, idx) => (
                          <TouchableOpacity accessibilityRole="button" key={u.id} style={[styles.tableRow, idx % 2 === 1 && styles.tableRowAlt]} onPress={() => setUtenteDettaglioTarget(u)}>
                            {/* MODIFICATO: su Android questa tabella non ha scroll orizzontale
                                (vedi ScrollView sotto) e la colonna Email è stretta — con
                                "numberOfLines={1}" gli indirizzi email più lunghi venivano
                                tagliati con "...". Su Android ora il testo va a capo invece
                                di essere troncato; su web/iOS resta su una riga perché lì la
                                tabella scorre orizzontalmente e c'è già lo spazio necessario. */}
                            <Text style={[styles.tableCell, styles.utentiColNome]} numberOfLines={Platform.OS === 'android' ? undefined : 1}>{u.nome}{u.bloccato ? ` (${t('utenteBloccatoBadge', lang)})` : ''}</Text>
                            <Text style={[styles.tableCell, styles.utentiColEmail]} numberOfLines={Platform.OS === 'android' ? undefined : 1}>{u.email}</Text>
                            {Platform.OS !== 'android' && (
                              <View style={styles.utentiColStato}>
                                <View style={[styles.statoBadge, { backgroundColor: u.primoAccessoEffettuato === false ? colors.warning : colors.success }]}>
                                  <Text style={styles.statoBadgeText}>{u.primoAccessoEffettuato === false ? t('invitoInAttesa', lang) : t('emailVerificata', lang)}</Text>
                                </View>
                              </View>
                            )}
                          </TouchableOpacity>
                        ))}
                      </View>
                    </ScrollView>
                  )}
                </View>
              )}

              {/* Sottovista: Richieste insegnanti (conferma di chi si registra come insegnante) */}
              {impostazioniVista === 'richiesteInsegnanti' && canConfermareInsegnanti && (
                <View style={styles.settingsCard}>
                  <Text style={styles.settingsCardTitle}>{lang === 'ar' ? 'طلبات المعلمين' : 'Richieste insegnanti'}</Text>
                  <Text style={[styles.infoTextSmall, { marginBottom: 14 }]}>
                    {lang === 'ar'
                      ? 'هؤلاء الأشخاص اختاروا "معلم" عند التسجيل. أكّد فقط من تعرف أنه معلم فعلاً. عند الرفض سيُطلب منه إكمال ملفه من جديد.'
                      : 'Queste persone hanno scelto "Insegnante" alla registrazione. Conferma solo chi sai che è davvero un insegnante. Se rifiuti, al prossimo accesso dovrà completare di nuovo il profilo.'}
                  </Text>
                  {richiesteInsegnanteInAttesa.length === 0 ? (
                    <Text style={styles.infoText}>{lang === 'ar' ? 'لا توجد طلبات معلّقة.' : 'Nessuna richiesta in attesa.'}</Text>
                  ) : (
                    richiesteInsegnanteInAttesa.map((u) => (
                      <View key={u.id} style={[styles.aulaCard, { flexDirection: 'column', alignItems: 'stretch', gap: 8 }]}>
                        <View>
                          <Text style={styles.aulaTitle}>{u.nome || u.email}</Text>
                          <Text style={styles.aulaDesc}>{u.email}</Text>
                          {!!u.richiestaInsegnanteIl && (
                            <Text style={styles.aulaDesc}>{formattaDataOra(u.richiestaInsegnanteIl, lang)}</Text>
                          )}
                        </View>
                        <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
                          <TouchableOpacity accessibilityRole="button" style={styles.primaryButtonSmall} onPress={() => decidiRichiestaInsegnante(u, true)}>
                            <Text style={styles.buttonTextSmall}>{lang === 'ar' ? 'تأكيد كمعلم' : 'Conferma insegnante'}</Text>
                          </TouchableOpacity>
                          <TouchableOpacity accessibilityRole="button" style={styles.smallDeleteBtn} onPress={() => decidiRichiestaInsegnante(u, false)}>
                            <Text style={styles.btnText}>{lang === 'ar' ? 'رفض' : 'Rifiuta'}</Text>
                          </TouchableOpacity>
                        </View>
                      </View>
                    ))
                  )}
                </View>
              )}

              {/* Sottovista: Domini */}
              {impostazioniVista === 'domini' && canGestireDominiEmail && (
                <View style={styles.settingsCard}>
                  <Text style={styles.settingsCardTitle}>{t('permessiDomini', lang)}</Text>
                  <View style={styles.formRow}>
                    <TextInput accessibilityLabel="es. bearzi.it" style={[styles.input, { flex: 1 }]} placeholder="es. bearzi.it" placeholderTextColor={colors.placeholder} autoCapitalize="none" value={nuovoDominio} onChangeText={setNuovoDominio} />
                    <TouchableOpacity accessibilityRole="button" style={styles.addButton} onPress={aggiungiDominio}>
                      <Text style={styles.addButtonText}>{t('aggiungiDominio', lang)}</Text>
                    </TouchableOpacity>
                  </View>
                  {dominiLista.length === 0 && (
                    <Text style={styles.infoText}>{t('nessunDominio', lang)}</Text>
                  )}
                  {dominiLista.map((d) => (
                    <View key={d.id} style={styles.rowBetween}>
                      <Text style={styles.infoText}>@{d.domain}</Text>
                      <TouchableOpacity accessibilityRole="button" style={styles.smallDeleteBtn} onPress={() => rimuoviDominio(d.id)}>
                        <Text style={styles.btnText}>{t('rimuovi', lang)}</Text>
                      </TouchableOpacity>
                    </View>
                  ))}
                </View>
              )}

              {/* Sottovista: Classi */}
              {impostazioniVista === 'classi' && canGestireClassi && (
                <View style={[styles.settingsCard, Platform.OS === 'web' && styles.settingsCardClassiWideWeb]}>
                  <Text style={styles.settingsCardTitle}>{t('gestioneClassi', lang)}</Text>

                  <View style={{ flexDirection: 'row', gap: 8, marginBottom: 14, flexWrap: 'wrap' }}>
                    <TouchableOpacity accessibilityRole="button"
                      style={[
                        styles.editToggleBtn,
                        { backgroundColor: modalitaModificaClassi ? colors.success : colors.primary }
                      ]}
                      onPress={() => setModalitaModificaClassi(!modalitaModificaClassi)}
                    >
                      <Text style={styles.editToggleBtnText}>{modalitaModificaClassi ? `✓ ${t('fine', lang)}` : `✎ ${t('modifica', lang)}`}</Text>
                    </TouchableOpacity>
                    <TouchableOpacity accessibilityRole="button"
                      style={[styles.editToggleBtn, { backgroundColor: colors.primary }]}
                      onPress={() => {
                        if (mostraFormAggiungiClasse && !classeInModifica) {
                          setMostraFormAggiungiClasse(false);
                        } else {
                          setClasseInModifica(null);
                          setNuovaClasseNome('');
                          setMostraFormAggiungiClasse(true);
                        }
                      }}
                    >
                      <Text style={styles.editToggleBtnText}>{Platform.OS === 'android' ? t('aggiungiClasse', lang) : `+ ${t('aggiungiClasse', lang)}`}</Text>
                    </TouchableOpacity>
                  </View>

                  {mostraFormAggiungiClasse && (
                    <View style={styles.formRow}>
                      <View style={{ flexDirection: 'row', gap: 8, marginRight: 8 }}>
                        <TouchableOpacity accessibilityRole="button"
                          style={[styles.editToggleBtn, { backgroundColor: nuovaClasseTipo === 'medie' ? colors.primary : colors.surfaceAlt }]}
                          onPress={() => setNuovaClasseTipo('medie')}
                        >
                          <Text style={[styles.editToggleBtnText, { color: nuovaClasseTipo === 'medie' ? colors.primaryText : colors.textMain }]}>{t('aulaStudioTipoMedie', lang)}</Text>
                        </TouchableOpacity>
                        <TouchableOpacity accessibilityRole="button"
                          style={[styles.editToggleBtn, { backgroundColor: nuovaClasseTipo === 'ipi' ? colors.primary : colors.surfaceAlt }]}
                          onPress={() => setNuovaClasseTipo('ipi')}
                        >
                          <Text style={[styles.editToggleBtnText, { color: nuovaClasseTipo === 'ipi' ? colors.primaryText : colors.textMain }]}>{t('aulaStudioTipoIpi', lang)}</Text>
                        </TouchableOpacity>
                      </View>
                      <TextInput accessibilityLabel={t('nomeClasse', lang)}
                        style={[styles.input, { flex: 1 }]}
                        placeholder={t('nomeClasse', lang)}
                        placeholderTextColor={colors.placeholder}
                        autoCapitalize="characters"
                        value={nuovaClasseNome}
                        onChangeText={setNuovaClasseNome}
                      />
                      <TextInput accessibilityLabel={t('capienza', lang)}
                        style={[styles.input, { width: 110 }]}
                        placeholder={t('capienza', lang)}
                        placeholderTextColor={colors.placeholder}
                        keyboardType="numeric"
                        value={nuovaClasseCapienza}
                        onChangeText={setNuovaClasseCapienza}
                      />
                      {nuovaClasseTipo === 'ipi' && (
                        <View style={{ flexDirection: 'row', gap: 6, alignItems: 'center' }}>
                          <Text style={styles.infoTextSmall}>{t('annoClasse', lang)}</Text>
                          {['', '1', '2', '3'].map((a) => (
                            <TouchableOpacity accessibilityRole="button"
                              key={a || 'auto'}
                              style={[styles.editToggleBtn, { backgroundColor: nuovaClasseAnno === a ? colors.primary : colors.surfaceAlt }]}
                              onPress={() => setNuovaClasseAnno(a)}
                            >
                              <Text style={[styles.editToggleBtnText, { color: nuovaClasseAnno === a ? colors.primaryText : colors.textMain }]}>{a ? numArabo(a, lang) : t('annoAuto', lang)}</Text>
                            </TouchableOpacity>
                          ))}
                        </View>
                      )}
                      {classeInModifica ? (
                        <>
                          <TouchableOpacity accessibilityRole="button" style={styles.addButton} onPress={aggiungiClasse}>
                            <Text style={styles.addButtonText}>{t('salvaClasse', lang)}</Text>
                          </TouchableOpacity>
                          <TouchableOpacity accessibilityRole="button" style={styles.smallEditBtn} onPress={annullaModificaClasse}>
                            <Text style={[styles.btnText, { color: isDarkMode ? '#F8FAFC' : '#0F172A' }]}>{t('annullaModifica', lang)}</Text>
                          </TouchableOpacity>
                        </>
                      ) : (
                        <TouchableOpacity accessibilityRole="button" style={styles.addButton} onPress={aggiungiClasse}>
                          <Text style={styles.addButtonText}>{t('aggiungiClasse', lang)}</Text>
                        </TouchableOpacity>
                      )}
                    </View>
                  )}

                  {classiLista.length === 0 && (
                    <Text style={styles.infoText}>{t('nessunaClasse', lang)}</Text>
                  )}
                  {[
                    { chiave: 'medie', titolo: t('aulaStudioTipoMedie', lang), elenco: classiLista.filter((c) => c.tipo === 'medie') },
                    { chiave: 'ipi', titolo: t('aulaStudioTipoIpi', lang), elenco: classiLista.filter((c) => c.tipo === 'ipi') },
                    { chiave: 'altro', titolo: t('classiDaClassificare', lang), elenco: classiLista.filter((c) => c.tipo !== 'medie' && c.tipo !== 'ipi') },
                  ].map((gruppo) => gruppo.elenco.length === 0 ? null : (
                    <View key={gruppo.chiave} style={{ marginBottom: 14 }}>
                      <Text style={[styles.sectionHeaderTitle, { fontSize: 15, marginBottom: 8 }]}>{gruppo.titolo}</Text>
                      {gruppo.chiave === 'altro' && modalitaModificaClassi && (
                        <View style={{ flexDirection: 'row', gap: 8, marginBottom: 10, flexWrap: 'wrap' }}>
                          <TouchableOpacity accessibilityRole="button" style={styles.smallEditBtn} onPress={() => classificaClassiNonAssegnate('medie')}>
                            <Text style={styles.btnText}>{t('classificaComeMedie', lang)}</Text>
                          </TouchableOpacity>
                          <TouchableOpacity accessibilityRole="button" style={styles.smallEditBtn} onPress={() => classificaClassiNonAssegnate('ipi')}>
                            <Text style={styles.btnText}>{t('classificaComeIpi', lang)}</Text>
                          </TouchableOpacity>
                        </View>
                      )}
                      <View style={styles.classiGrid}>
                        {gruppo.elenco.map((c) => (
                          <View key={c.id} style={styles.classeCard}>
                            <Text style={styles.classeCardNome} numberOfLines={1}>{gruppo.chiave === 'medie' ? nomeClasseVisibile(c.nome) : c.nome}</Text>
                            {modalitaModificaClassi && (
                              <View style={styles.classeCardAzioni}>
                                <TouchableOpacity accessibilityRole="button" style={styles.classeCardBtnModifica} onPress={() => avviaModificaClasse(c)}>
                                  <Text style={styles.classeCardBtnModificaText}>{t('modifica', lang)}</Text>
                                </TouchableOpacity>
                                <TouchableOpacity accessibilityRole="button" accessibilityLabel={lang === 'ar' ? 'إغلاق' : 'Chiudi'} style={styles.classeCardBtnRimuovi} onPress={() => eliminaClasse(c.id)}>
                                  <Text style={styles.classeCardBtnRimuoviText}>✕</Text>
                                </TouchableOpacity>
                              </View>
                            )}
                          </View>
                        ))}
                      </View>
                    </View>
                  ))}
                </View>
              )}

              {/* Sottovista: Reset */}
              {impostazioniVista === 'reset' && canResettareDati && (
                <View style={styles.resetPanelCard}>
                  <Text style={[styles.aulaTitle, { color: colors.accento, marginBottom: 14 }]}>{t('areaResetGestore', lang)}</Text>

                  <Text style={[styles.label, { marginBottom: 10 }]}>{t('resetSceltaTipo', lang)}</Text>
                  <View style={{ flexDirection: 'row', gap: 10, marginBottom: 16, flexWrap: 'wrap' }}>
                    <TouchableOpacity accessibilityRole="button"
                      style={[styles.tabButton, resetTipoSelezionato === 'prenotazioni' && styles.tabButtonActive]}
                      onPress={() => setResetTipoSelezionato('prenotazioni')}
                    >
                      <Text style={[styles.tabButtonText, resetTipoSelezionato === 'prenotazioni' && styles.tabButtonTextActive]}>{t('resetTipoPrenotazioni', lang)}</Text>
                    </TouchableOpacity>
                    <TouchableOpacity accessibilityRole="button"
                      style={[styles.tabButton, resetTipoSelezionato === 'manutenzione' && styles.tabButtonActive]}
                      onPress={() => setResetTipoSelezionato('manutenzione')}
                    >
                      <Text style={[styles.tabButtonText, resetTipoSelezionato === 'manutenzione' && styles.tabButtonTextActive]}>{t('resetTipoManutenzione', lang)}</Text>
                    </TouchableOpacity>
                  </View>

                  {resetTipoSelezionato === 'prenotazioni' ? (
                    // Reset prenotazioni
                    <>
                      <Text style={[styles.label, { marginBottom: 10 }]}>{t('selezionaModalitaReset', lang)}</Text>
                      <View style={{ flexDirection: 'row', gap: 10, marginBottom: 16, flexWrap: 'wrap' }}>
                        <TouchableOpacity accessibilityRole="button" style={[styles.tabButton, resetModalita === 'mensile' && styles.tabButtonActive]} onPress={() => setResetModalita('mensile')}>
                          <Text style={[styles.tabButtonText, resetModalita === 'mensile' && styles.tabButtonTextActive]}>{t('mensile', lang)}</Text>
                        </TouchableOpacity>
                        <TouchableOpacity accessibilityRole="button" style={[styles.tabButton, resetModalita === 'annuale' && styles.tabButtonActive]} onPress={() => setResetModalita('annuale')}>
                          <Text style={[styles.tabButtonText, resetModalita === 'annuale' && styles.tabButtonTextActive]}>{t('annuale', lang)}</Text>
                        </TouchableOpacity>
                      </View>

                      {resetModalita === 'mensile' ? (
                        <View style={{ marginBottom: 16 }}>
                          <Text style={[styles.label, { marginBottom: 10 }]}>{t('selezionaMese', lang)}</Text>
                          <TouchableOpacity accessibilityRole="button" style={styles.dropdownTrigger} onPress={() => setResetMeseDropdownAperto(true)}>
                            <Text style={styles.dropdownTriggerText}>{formattaMeseAnno(resetMeseSelezionato, lang)}</Text>
                            <Text style={styles.dropdownArrow}>▼</Text>
                          </TouchableOpacity>
                          <Modal visible={resetMeseDropdownAperto} animationType="fade" transparent onRequestClose={() => setResetMeseDropdownAperto(false)}>
                            <TouchableOpacity style={styles.modalOverlay} activeOpacity={1} onPress={() => setResetMeseDropdownAperto(false)}>
                              <View style={styles.dropdownOptionsList}>
                                {['01','02','03','04','05','06','07','08','09','10','11','12'].map((m) => {
                                  const annoCorrente = resetMeseSelezionato.split('-')[0] || String(new Date().getFullYear());
                                  const ym = `${annoCorrente}-${m}`;
                                  const attivo = resetMeseSelezionato === ym;
                                  return (
                                    <TouchableOpacity accessibilityRole="button" key={ym} style={[styles.dropdownOption, attivo && styles.dropdownOptionActive]} onPress={() => { setResetMeseSelezionato(ym); setResetMeseDropdownAperto(false); }}>
                                      <Text style={[styles.dropdownOptionText, attivo && styles.dropdownOptionTextActive]}>{formattaMeseAnno(ym, lang)}</Text>
                                    </TouchableOpacity>
                                  );
                                })}
                              </View>
                            </TouchableOpacity>
                          </Modal>
                        </View>
                      ) : (
                        <View style={{ marginBottom: 16 }}>
                          <Text style={[styles.label, { marginBottom: 10 }]}>{t('selezionaAnno', lang)}</Text>
                          <TextInput accessibilityLabel="2026"
                            style={styles.input}
                            placeholder="2026"
                            placeholderTextColor={colors.placeholder}
                            keyboardType="numeric"
                            value={resetAnnoSelezionato}
                            onChangeText={setResetAnnoSelezionato}
                          />
                        </View>
                      )}

                      <TouchableOpacity accessibilityRole="button" style={[styles.primaryButton, { backgroundColor: colors.danger, marginTop: 8 }]} onPress={eseguiResetPrenotazioni}>
                        <Text style={[styles.buttonText, { color: colors.testoSuStato }]}>{t('eseguiReset', lang)}</Text>
                      </TouchableOpacity>
                    </>
                  ) : (
                    // Reset manutenzione (archivio)
                    <>
                      <Text style={[styles.label, { marginBottom: 10 }]}>{t('selezionaModalitaReset', lang)}</Text>
                      <View style={{ flexDirection: 'row', gap: 10, marginBottom: 16, flexWrap: 'wrap' }}>
                        <TouchableOpacity accessibilityRole="button" style={[styles.tabButton, archivioManutenzioneModalita === 'mensile' && styles.tabButtonActive]} onPress={() => setArchivioManutenzioneModalita('mensile')}>
                          <Text style={[styles.tabButtonText, archivioManutenzioneModalita === 'mensile' && styles.tabButtonTextActive]}>{t('mensile', lang)}</Text>
                        </TouchableOpacity>
                        <TouchableOpacity accessibilityRole="button" style={[styles.tabButton, archivioManutenzioneModalita === 'annuale' && styles.tabButtonActive]} onPress={() => setArchivioManutenzioneModalita('annuale')}>
                          <Text style={[styles.tabButtonText, archivioManutenzioneModalita === 'annuale' && styles.tabButtonTextActive]}>{t('annuale', lang)}</Text>
                        </TouchableOpacity>
                      </View>

                      {archivioManutenzioneModalita === 'mensile' ? (
                        <View style={{ marginBottom: 16 }}>
                          <Text style={[styles.label, { marginBottom: 10 }]}>{t('selezionaMese', lang)}</Text>
                          <TouchableOpacity accessibilityRole="button" style={styles.dropdownTrigger} onPress={() => setArchivioManutenzioneMeseDropdownAperto(true)}>
                            <Text style={styles.dropdownTriggerText}>{formattaMeseAnno(archivioManutenzioneMeseSelezionato, lang)}</Text>
                            <Text style={styles.dropdownArrow}>▼</Text>
                          </TouchableOpacity>
                          <Modal visible={archivioManutenzioneMeseDropdownAperto} animationType="fade" transparent onRequestClose={() => setArchivioManutenzioneMeseDropdownAperto(false)}>
                            <TouchableOpacity style={styles.modalOverlay} activeOpacity={1} onPress={() => setArchivioManutenzioneMeseDropdownAperto(false)}>
                              <View style={styles.dropdownOptionsList}>
                                <ScrollView style={{ maxHeight: 400 }}>
                                  {['01','02','03','04','05','06','07','08','09','10','11','12'].map((m) => {
                                    const annoCorrente = archivioManutenzioneMeseSelezionato.split('-')[0] || String(new Date().getFullYear());
                                    const ym = `${annoCorrente}-${m}`;
                                    const attivo = archivioManutenzioneMeseSelezionato === ym;
                                    return (
                                      <TouchableOpacity accessibilityRole="button" key={ym} style={[styles.dropdownOption, attivo && styles.dropdownOptionActive]} onPress={() => { setArchivioManutenzioneMeseSelezionato(ym); setArchivioManutenzioneMeseDropdownAperto(false); }}>
                                        <Text style={[styles.dropdownOptionText, attivo && styles.dropdownOptionTextActive]}>{formattaMeseAnno(ym, lang)}</Text>
                                      </TouchableOpacity>
                                    );
                                  })}
                                </ScrollView>
                              </View>
                            </TouchableOpacity>
                          </Modal>
                        </View>
                      ) : (
                        <View style={{ marginBottom: 16 }}>
                          <Text style={[styles.label, { marginBottom: 10 }]}>{t('selezionaAnno', lang)}</Text>
                          <TextInput accessibilityLabel="2026"
                            style={styles.input}
                            placeholder="2026"
                            placeholderTextColor={colors.placeholder}
                            keyboardType="numeric"
                            value={archivioManutenzioneAnnoSelezionato}
                            onChangeText={setArchivioManutenzioneAnnoSelezionato}
                          />
                        </View>
                      )}

                      <TouchableOpacity accessibilityRole="button" style={styles.checkboxRow} onPress={() => setArchivioManutenzioneIncludiNonRisolte(!archivioManutenzioneIncludiNonRisolte)}>
                        <View style={[styles.checkboxBox, archivioManutenzioneIncludiNonRisolte && styles.checkboxBoxChecked]}>
                          {archivioManutenzioneIncludiNonRisolte && <Text style={styles.checkboxCheckmark}>✓</Text>}
                        </View>
                        <Text style={styles.checkboxLabel}>{t('eliminaAncheNonRisolte', lang)}</Text>
                      </TouchableOpacity>

                      <TouchableOpacity accessibilityRole="button" style={[styles.primaryButton, { backgroundColor: colors.danger, marginTop: 8 }]} onPress={eliminaArchivioManutenzione}>
                        <Text style={[styles.buttonText, { color: colors.testoSuStato }]}>{t('eseguiResetManutenzione', lang)}</Text>
                      </TouchableOpacity>
                    </>
                  )}
                </View>
              )}

              {/* Sottovista: Blocca */}
              {impostazioniVista === 'blocca' && canGestireUtenti && (() => {
                const queryBlocco = bloccaCercaQuery.trim().toLowerCase();
                const suggerimentiBlocco = queryBlocco.length === 0 ? [] : utentiLista
                  .filter((u) => {
                    if (u.email === user.email) return false;
                    const nomeMatch = u.nome && u.nome.toLowerCase().includes(queryBlocco);
                    const emailMatch = u.email && u.email.toLowerCase().includes(queryBlocco);
                    return nomeMatch || emailMatch;
                  })
                  .slice(0, 8);

                const utentiPeriodo = utentiLista
                  .filter((u) => {
                    if (!u.createdAt) return false;
                    return bloccaModalita === 'mensile'
                      ? u.createdAt.startsWith(bloccaMeseSelezionato)
                      : u.createdAt.startsWith(bloccaAnnoSelezionato);
                  })
                  .sort((a, b) => (a.nome || '').localeCompare(b.nome || ''));

                return (
                  <View style={styles.resetPanelCard}>
                    <Text style={[styles.aulaTitle, { color: colors.accento, marginBottom: 14 }]}>{t('areaBloccaGestore', lang)}</Text>

                    <Text style={[styles.label, { marginBottom: 10 }]}>{t('cercaUtente', lang)}</Text>
                    <TextInput accessibilityLabel={t('cercaUtenteBlocco', lang)}
                      style={styles.input}
                      placeholder={t('cercaUtenteBlocco', lang)}
                      placeholderTextColor={colors.placeholder}
                      autoCapitalize="none"
                      value={bloccaCercaQuery}
                      onChangeText={setBloccaCercaQuery}
                    />
                    {queryBlocco.length > 0 && (
                      <View style={[styles.dropdownOptionsList, { width: '100%', maxWidth: undefined, marginBottom: 16 }]}>
                        {suggerimentiBlocco.length === 0 ? (
                          <Text style={{ color: colors.textMuted, fontSize: 13, padding: 10 }}>{t('nessunUtenteTrovatoBlocco', lang)}</Text>
                        ) : suggerimentiBlocco.map((u) => (
                          <View key={u.id} style={[styles.dropdownOption, { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }]}>
                            <View style={{ flexShrink: 1 }}>
                              <Text style={styles.dropdownOptionText}>{u.nome}</Text>
                              <Text style={{ color: colors.textMuted, fontSize: 12 }}>{u.email}</Text>
                            </View>
                            <TouchableOpacity accessibilityRole="button"
                              style={[styles.excelDeleteBtn, { backgroundColor: u.bloccato ? colors.success : colors.danger, margin: 0 }]}
                              onPress={() => eseguiBloccoSingolo(u, !u.bloccato)}
                            >
                              <Text style={styles.excelDeleteText}>{u.bloccato ? t('sbloccaSingolo', lang) : t('bloccaSingolo', lang)}</Text>
                            </TouchableOpacity>
                          </View>
                        ))}
                      </View>
                    )}

                    <Text style={[styles.label, { marginBottom: 10 }]}>{t('bloccaSceltaModalita', lang)}</Text>
                    <View style={{ flexDirection: 'row', gap: 10, marginBottom: 16, flexWrap: 'wrap' }}>
                      <TouchableOpacity accessibilityRole="button"
                        style={[styles.tabButton, bloccaModalita === 'mensile' && styles.tabButtonActive]}
                        onPress={() => setBloccaModalita('mensile')}
                      >
                        <Text style={[styles.tabButtonText, bloccaModalita === 'mensile' && styles.tabButtonTextActive]}>{t('mensile', lang)}</Text>
                      </TouchableOpacity>
                      <TouchableOpacity accessibilityRole="button"
                        style={[styles.tabButton, bloccaModalita === 'annuale' && styles.tabButtonActive]}
                        onPress={() => setBloccaModalita('annuale')}
                      >
                        <Text style={[styles.tabButtonText, bloccaModalita === 'annuale' && styles.tabButtonTextActive]}>{t('annuale', lang)}</Text>
                      </TouchableOpacity>
                    </View>

                    {bloccaModalita === 'mensile' ? (
                      <View style={{ marginBottom: 16 }}>
                        <Text style={[styles.label, { marginBottom: 10 }]}>{t('selezionaMese', lang)}</Text>
                        <TouchableOpacity accessibilityRole="button" style={styles.dropdownTrigger} onPress={() => setBloccaMeseDropdownAperto(true)}>
                          <Text style={styles.dropdownTriggerText}>{formattaMeseAnno(bloccaMeseSelezionato, lang)}</Text>
                          <Text style={styles.dropdownArrow}>▼</Text>
                        </TouchableOpacity>
                        <Modal visible={bloccaMeseDropdownAperto} animationType="fade" transparent onRequestClose={() => setBloccaMeseDropdownAperto(false)}>
                          <TouchableOpacity style={styles.modalOverlay} activeOpacity={1} onPress={() => setBloccaMeseDropdownAperto(false)}>
                            <View style={styles.dropdownOptionsList}>
                              <ScrollView style={{ maxHeight: 400 }}>
                                {['01','02','03','04','05','06','07','08','09','10','11','12'].map((m) => {
                                  const annoCorrente = bloccaMeseSelezionato.split('-')[0] || String(new Date().getFullYear());
                                  const ym = `${annoCorrente}-${m}`;
                                  const attivo = bloccaMeseSelezionato === ym;
                                  return (
                                    <TouchableOpacity accessibilityRole="button" key={ym} style={[styles.dropdownOption, attivo && styles.dropdownOptionActive]} onPress={() => { setBloccaMeseSelezionato(ym); setBloccaMeseDropdownAperto(false); }}>
                                      <Text style={[styles.dropdownOptionText, attivo && styles.dropdownOptionTextActive]}>{formattaMeseAnno(ym, lang)}</Text>
                                    </TouchableOpacity>
                                  );
                                })}
                              </ScrollView>
                            </View>
                          </TouchableOpacity>
                        </Modal>
                      </View>
                    ) : (
                      <View style={{ marginBottom: 16 }}>
                        <Text style={[styles.label, { marginBottom: 10 }]}>{t('selezionaAnno', lang)}</Text>
                        <TextInput accessibilityLabel="2026"
                          style={styles.input}
                          placeholder="2026"
                          placeholderTextColor={colors.placeholder}
                          keyboardType="numeric"
                          value={bloccaAnnoSelezionato}
                          onChangeText={setBloccaAnnoSelezionato}
                        />
                      </View>
                    )}

                    <View style={{ flexDirection: 'row', gap: 10, flexWrap: 'wrap' }}>
                      <TouchableOpacity accessibilityRole="button" style={[styles.primaryButton, { backgroundColor: colors.danger, marginTop: 8, flexGrow: 1 }]} onPress={() => eseguiBloccoUtenti(true)}>
                        <Text style={[styles.buttonText, { color: colors.testoSuStato }]}>{t('bloccaUtentiAzione', lang)}</Text>
                      </TouchableOpacity>
                      <TouchableOpacity accessibilityRole="button" style={[styles.primaryButton, { backgroundColor: colors.success, marginTop: 8, flexGrow: 1 }]} onPress={() => eseguiBloccoUtenti(false)}>
                        <Text style={[styles.buttonText, { color: colors.testoSuStato }]}>{t('sbloccaUtentiAzione', lang)}</Text>
                      </TouchableOpacity>
                    </View>

                    <Text style={[styles.label, { marginTop: 20, marginBottom: 10 }]}>{t('elencoUtentiPeriodo', lang)}</Text>
                    {utentiPeriodo.length === 0 ? (
                      <Text style={{ color: colors.textMuted, fontSize: 13 }}>{t('nessunUtentePeriodo', lang)}</Text>
                    ) : Platform.OS === 'web' ? (
                      // Avvolta in uno scroll orizzontale (come le altre tabelle) invece di un View
                      // fisso: prima, se nome/email non entravano nella larghezza disponibile, il
                      // testo troncava con "…" senza nessun modo per recuperarlo.
                      <ScrollView horizontal showsHorizontalScrollIndicator={true} style={styles.tableScrollWrap}>
                        <View style={[styles.excelTable, { minWidth: '100%' }]}>
                          <View style={styles.excelRowHeader}>
                            <Text style={[styles.excelCellHeader, { flex: 2, minWidth: 140 }]}>{t('nome', lang)}</Text>
                            <Text style={[styles.excelCellHeader, { flex: 2, minWidth: 180 }]}>{t('email', lang)}</Text>
                            <Text style={[styles.excelCellHeader, { flex: 2, minWidth: 140 }]}>{t('colonnaRegistrazione', lang)}</Text>
                            <Text style={[styles.excelCellHeader, { flex: 1, minWidth: 110 }]}>{t('colonnaAzione', lang)}</Text>
                          </View>
                          {utentiPeriodo.map((u, idx) => (
                            <View key={u.id} style={[styles.excelRow, idx % 2 === 0 ? styles.excelRowEven : styles.excelRowOdd]}>
                              <Text style={[styles.excelCell, { flex: 2, minWidth: 140 }]} numberOfLines={1}>{u.nome}{u.bloccato ? ` (${t('utenteBloccatoBadge', lang)})` : ''}</Text>
                              <Text style={[styles.excelCell, { flex: 2, minWidth: 180 }]} numberOfLines={1}>{u.email}</Text>
                              <Text style={[styles.excelCell, { flex: 2, minWidth: 140 }]} numberOfLines={1}>{formattaDataOra(u.createdAt, lang)}</Text>
                              <View style={{ flex: 1, minWidth: 110, alignItems: 'center', padding: 10 }}>
                                {u.email !== user.email && (
                                  <TouchableOpacity accessibilityRole="button"
                                    style={[styles.excelDeleteBtn, { backgroundColor: u.bloccato ? colors.success : colors.danger, margin: 0 }]}
                                    onPress={() => eseguiBloccoSingolo(u, !u.bloccato)}
                                  >
                                    <Text style={styles.excelDeleteText}>{u.bloccato ? t('sbloccaSingolo', lang) : t('bloccaSingolo', lang)}</Text>
                                  </TouchableOpacity>
                                )}
                              </View>
                            </View>
                          ))}
                        </View>
                      </ScrollView>
                    ) : (
                      // ---- Versione Android: righe orizzontali compatte (Nome + Email), con "Apri" per i dettagli ----
                      <View>
                        <Text style={[styles.compactHintText, isRTL && { textAlign: 'right' }]}>
                          {t('toccaPerDettagli', lang)}
                        </Text>
                        <View style={styles.excelTable}>
                          {utentiPeriodo.map((u, idx) => {
                            const espansa = !!righeEspanseBloccoUtenti[u.id];
                            return (
                              <View key={u.id} style={[idx % 2 === 0 ? styles.excelRowEven : styles.excelRowOdd, idx !== utentiPeriodo.length - 1 && { borderBottomWidth: 1, borderColor: colors.surface }]}>
                                <TouchableOpacity accessibilityRole="button"
                                  style={styles.compactUserRow}
                                  onPress={() => setRigheEspanseBloccoUtenti(prev => ({ ...prev, [u.id]: !prev[u.id] }))}
                                >
                                  <View style={{ flex: 1 }}>
                                    <Text style={[styles.compactUserName, isRTL && { textAlign: 'right' }]} numberOfLines={1}>
                                      {u.nome}{u.bloccato ? ` (${t('utenteBloccatoBadge', lang)})` : ''}
                                    </Text>
                                    {/* Senza limite di righe: un'email lunga va a capo invece di troncare con "…". */}
                                    <Text style={[styles.compactUserEmail, isRTL && { textAlign: 'right' }]}>{u.email}</Text>
                                  </View>
                                  <Text style={styles.compactUserExpandIcon}>{espansa ? '▲' : '▼'}</Text>
                                </TouchableOpacity>
                                {espansa && (
                                  <View style={[styles.compactUserDetails, isRTL && { alignItems: 'flex-end' }]}>
                                    <Text style={[styles.compactUserDetailRow, isRTL && { textAlign: 'right' }]}>
                                      {t('colonnaRegistrazione', lang)}: {formattaDataOra(u.createdAt, lang)}
                                    </Text>
                                    {u.email !== user.email && (
                                      <TouchableOpacity accessibilityRole="button"
                                        style={[styles.excelDeleteBtn, { backgroundColor: u.bloccato ? colors.success : colors.danger, alignSelf: isRTL ? 'flex-end' : 'flex-start', marginTop: 8 }]}
                                        onPress={() => eseguiBloccoSingolo(u, !u.bloccato)}
                                      >
                                        <Text style={styles.excelDeleteText}>{u.bloccato ? t('sbloccaSingolo', lang) : t('bloccaSingolo', lang)}</Text>
                                      </TouchableOpacity>
                                    )}
                                  </View>
                                )}
                              </View>
                            );
                          })}
                        </View>
                      </View>
                    )}
                  </View>
                );
              })()}

              {/* Sottovista: Esporta */}
              {impostazioniVista === 'esporta' && (canEsportareUtentiPrenotazioni || canEsportarePrenotazioniSegnalazioni || canGestireAulaStudio) && (
                <View style={styles.resetPanelCard}>
                  <Text style={[styles.aulaTitle, { color: colors.accento, marginBottom: 14 }]}>{t('areaEsportaGestore', lang)}</Text>

                  <Text style={[styles.label, { marginBottom: 10 }]}>{t('resetSceltaTipo', lang)}</Text>
                  <View style={{ flexDirection: 'row', gap: 10, marginBottom: 16, flexWrap: 'wrap' }}>
                    {(canEsportareUtentiPrenotazioni || canEsportarePrenotazioniSegnalazioni) && (
                      <TouchableOpacity accessibilityRole="button"
                        style={[styles.tabButton, esportaTipoSelezionato === 'prenotazioni' && styles.tabButtonActive]}
                        onPress={() => setEsportaTipoSelezionato('prenotazioni')}
                      >
                        <Text style={[styles.tabButtonText, esportaTipoSelezionato === 'prenotazioni' && styles.tabButtonTextActive]}>{t('resetTipoPrenotazioni', lang)}</Text>
                      </TouchableOpacity>
                    )}
                    {canGestireAulaStudio && (
                      <TouchableOpacity accessibilityRole="button"
                        style={[styles.tabButton, esportaTipoSelezionato === 'aulaStudio' && styles.tabButtonActive]}
                        onPress={() => setEsportaTipoSelezionato('aulaStudio')}
                      >
                        <Text style={[styles.tabButtonText, esportaTipoSelezionato === 'aulaStudio' && styles.tabButtonTextActive]}>
                          {lang === 'ar' ? 'قاعة الدراسة' : 'Aula Studio'}
                        </Text>
                      </TouchableOpacity>
                    )}
                    {canEsportarePrenotazioniSegnalazioni && (
                      <TouchableOpacity accessibilityRole="button"
                        style={[styles.tabButton, esportaTipoSelezionato === 'manutenzione' && styles.tabButtonActive]}
                        onPress={() => setEsportaTipoSelezionato('manutenzione')}
                      >
                        <Text style={[styles.tabButtonText, esportaTipoSelezionato === 'manutenzione' && styles.tabButtonTextActive]}>{t('resetTipoManutenzione', lang)}</Text>
                      </TouchableOpacity>
                    )}
                    {canEsportareUtentiPrenotazioni && (
                      <TouchableOpacity accessibilityRole="button"
                        style={[styles.tabButton, esportaTipoSelezionato === 'utenti' && styles.tabButtonActive]}
                        onPress={() => setEsportaTipoSelezionato('utenti')}
                      >
                        <Text style={[styles.tabButtonText, esportaTipoSelezionato === 'utenti' && styles.tabButtonTextActive]}>{t('resetTipoUtenti', lang)}</Text>
                      </TouchableOpacity>
                    )}
                  </View>

                  {esportaTipoSelezionato === 'aulaStudio' && canGestireAulaStudio && (
                    <AulaStudioEsportaPanel
                      db={db}
                      lang={lang as any}
                      colors={colors as any}
                      t={t}
                      mostraAlert={mostraAlert}
                      scriviECondividiExcel={scriviECondividiExcel}
                      userRole={userRole}
                    />
                  )}

                  {esportaTipoSelezionato === 'prenotazioni' && (canEsportareUtentiPrenotazioni || canEsportarePrenotazioniSegnalazioni) && (
                    <>
                      <Text style={[styles.label, { marginBottom: 10 }]}>{t('selezionaModalitaReset', lang)}</Text>
                      <View style={{ flexDirection: 'row', gap: 10, marginBottom: 16, flexWrap: 'wrap' }}>
                        <TouchableOpacity accessibilityRole="button" style={[styles.tabButton, resetModalita === 'mensile' && styles.tabButtonActive]} onPress={() => setResetModalita('mensile')}>
                          <Text style={[styles.tabButtonText, resetModalita === 'mensile' && styles.tabButtonTextActive]}>{t('mensile', lang)}</Text>
                        </TouchableOpacity>
                        <TouchableOpacity accessibilityRole="button" style={[styles.tabButton, resetModalita === 'annuale' && styles.tabButtonActive]} onPress={() => setResetModalita('annuale')}>
                          <Text style={[styles.tabButtonText, resetModalita === 'annuale' && styles.tabButtonTextActive]}>{t('annuale', lang)}</Text>
                        </TouchableOpacity>
                      </View>

                      {resetModalita === 'mensile' ? (
                        <View style={{ marginBottom: 16 }}>
                          <Text style={[styles.label, { marginBottom: 10 }]}>{t('selezionaMese', lang)}</Text>
                          <TouchableOpacity accessibilityRole="button" style={styles.dropdownTrigger} onPress={() => setResetMeseDropdownAperto(true)}>
                            <Text style={styles.dropdownTriggerText}>{formattaMeseAnno(resetMeseSelezionato, lang)}</Text>
                            <Text style={styles.dropdownArrow}>▼</Text>
                          </TouchableOpacity>
                          <Modal visible={resetMeseDropdownAperto} animationType="fade" transparent onRequestClose={() => setResetMeseDropdownAperto(false)}>
                            <TouchableOpacity style={styles.modalOverlay} activeOpacity={1} onPress={() => setResetMeseDropdownAperto(false)}>
                              <View style={styles.dropdownOptionsList}>
                                {['01','02','03','04','05','06','07','08','09','10','11','12'].map((m) => {
                                  const annoCorrente = resetMeseSelezionato.split('-')[0] || String(new Date().getFullYear());
                                  const ym = `${annoCorrente}-${m}`;
                                  const attivo = resetMeseSelezionato === ym;
                                  return (
                                    <TouchableOpacity accessibilityRole="button" key={ym} style={[styles.dropdownOption, attivo && styles.dropdownOptionActive]} onPress={() => { setResetMeseSelezionato(ym); setResetMeseDropdownAperto(false); }}>
                                      <Text style={[styles.dropdownOptionText, attivo && styles.dropdownOptionTextActive]}>{formattaMeseAnno(ym, lang)}</Text>
                                    </TouchableOpacity>
                                  );
                                })}
                              </View>
                            </TouchableOpacity>
                          </Modal>
                        </View>
                      ) : (
                        <View style={{ marginBottom: 16 }}>
                          <Text style={[styles.label, { marginBottom: 10 }]}>{t('selezionaAnno', lang)}</Text>
                          <TextInput accessibilityLabel="2026"
                            style={styles.input}
                            placeholder="2026"
                            placeholderTextColor={colors.placeholder}
                            keyboardType="numeric"
                            value={resetAnnoSelezionato}
                            onChangeText={setResetAnnoSelezionato}
                          />
                        </View>
                      )}

                      <TouchableOpacity accessibilityRole="button"
                        style={[styles.primaryButton, { backgroundColor: colors.primary, opacity: esportazioneInCorso ? 0.6 : 1, marginTop: 8 }]}
                        onPress={esportaPrenotazioniExcel}
                        disabled={esportazioneInCorso}
                      >
                        {esportazioneInCorso ? <ActivityIndicator color="#FFFFFF" /> : <Text style={[styles.buttonText, { color: '#FFFFFF' }]}>📊 {t('esportaExcelDettagliato', lang)}</Text>}
                      </TouchableOpacity>
                    </>
                  )}

                  {esportaTipoSelezionato === 'manutenzione' && canEsportarePrenotazioniSegnalazioni && (
                    <>
                      <Text style={[styles.label, { marginBottom: 10 }]}>{t('selezionaModalitaReset', lang)}</Text>
                      <View style={{ flexDirection: 'row', gap: 10, marginBottom: 16, flexWrap: 'wrap' }}>
                        <TouchableOpacity accessibilityRole="button" style={[styles.tabButton, archivioManutenzioneModalita === 'mensile' && styles.tabButtonActive]} onPress={() => setArchivioManutenzioneModalita('mensile')}>
                          <Text style={[styles.tabButtonText, archivioManutenzioneModalita === 'mensile' && styles.tabButtonTextActive]}>{t('mensile', lang)}</Text>
                        </TouchableOpacity>
                        <TouchableOpacity accessibilityRole="button" style={[styles.tabButton, archivioManutenzioneModalita === 'annuale' && styles.tabButtonActive]} onPress={() => setArchivioManutenzioneModalita('annuale')}>
                          <Text style={[styles.tabButtonText, archivioManutenzioneModalita === 'annuale' && styles.tabButtonTextActive]}>{t('annuale', lang)}</Text>
                        </TouchableOpacity>
                      </View>

                      {archivioManutenzioneModalita === 'mensile' ? (
                        <View style={{ marginBottom: 16 }}>
                          <Text style={[styles.label, { marginBottom: 10 }]}>{t('selezionaMese', lang)}</Text>
                          <TouchableOpacity accessibilityRole="button" style={styles.dropdownTrigger} onPress={() => setArchivioManutenzioneMeseDropdownAperto(true)}>
                            <Text style={styles.dropdownTriggerText}>{formattaMeseAnno(archivioManutenzioneMeseSelezionato, lang)}</Text>
                            <Text style={styles.dropdownArrow}>▼</Text>
                          </TouchableOpacity>
                          <Modal visible={archivioManutenzioneMeseDropdownAperto} animationType="fade" transparent onRequestClose={() => setArchivioManutenzioneMeseDropdownAperto(false)}>
                            <TouchableOpacity style={styles.modalOverlay} activeOpacity={1} onPress={() => setArchivioManutenzioneMeseDropdownAperto(false)}>
                              <View style={styles.dropdownOptionsList}>
                                <ScrollView style={{ maxHeight: 400 }}>
                                  {['01','02','03','04','05','06','07','08','09','10','11','12'].map((m) => {
                                    const annoCorrente = archivioManutenzioneMeseSelezionato.split('-')[0] || String(new Date().getFullYear());
                                    const ym = `${annoCorrente}-${m}`;
                                    const attivo = archivioManutenzioneMeseSelezionato === ym;
                                    return (
                                      <TouchableOpacity accessibilityRole="button" key={ym} style={[styles.dropdownOption, attivo && styles.dropdownOptionActive]} onPress={() => { setArchivioManutenzioneMeseSelezionato(ym); setArchivioManutenzioneMeseDropdownAperto(false); }}>
                                        <Text style={[styles.dropdownOptionText, attivo && styles.dropdownOptionTextActive]}>{formattaMeseAnno(ym, lang)}</Text>
                                      </TouchableOpacity>
                                    );
                                  })}
                                </ScrollView>
                              </View>
                            </TouchableOpacity>
                          </Modal>
                        </View>
                      ) : (
                        <View style={{ marginBottom: 16 }}>
                          <Text style={[styles.label, { marginBottom: 10 }]}>{t('selezionaAnno', lang)}</Text>
                          <TextInput accessibilityLabel="2026"
                            style={styles.input}
                            placeholder="2026"
                            placeholderTextColor={colors.placeholder}
                            keyboardType="numeric"
                            value={archivioManutenzioneAnnoSelezionato}
                            onChangeText={setArchivioManutenzioneAnnoSelezionato}
                          />
                        </View>
                      )}

                      <TouchableOpacity accessibilityRole="button"
                        style={[styles.primaryButton, { backgroundColor: colors.primary, opacity: esportazioneInCorso ? 0.6 : 1, marginTop: 8 }]}
                        onPress={esportaManutenzioneExcel}
                        disabled={esportazioneInCorso}
                      >
                        {esportazioneInCorso ? <ActivityIndicator color="#FFFFFF" /> : <Text style={[styles.buttonText, { color: '#FFFFFF' }]}>📊 {t('esportaExcelDettagliato', lang)}</Text>}
                      </TouchableOpacity>
                    </>
                  )}

                  {esportaTipoSelezionato === 'utenti' && canEsportareUtentiPrenotazioni && (
                    <TouchableOpacity accessibilityRole="button"
                      style={[styles.primaryButton, { backgroundColor: colors.primary, opacity: esportazioneInCorso ? 0.6 : 1, marginTop: 8 }]}
                      onPress={esportaUtentiExcel}
                      disabled={esportazioneInCorso}
                    >
                      {esportazioneInCorso ? <ActivityIndicator color="#FFFFFF" /> : <Text style={[styles.buttonText, { color: '#FFFFFF' }]}>📊 {t('esportaExcelDettagliato', lang)}</Text>}
                    </TouchableOpacity>
                  )}
                </View>
              )}

              {/* Sottovista: Registro Attività */}
              {impostazioniVista === 'registro' && canVedereRegistroAttivita && (() => {
                const datiFiltrati = registroAttivita.filter(r => {
                  if (filtroTipoRegistro !== 'Tutte' && r.tipo !== filtroTipoRegistro) return false;
                  const chiave = filtroModalitaRegistro === 'mensile' ? filtroMeseRegistro : filtroAnnoRegistro;
                  return r.timestamp && r.timestamp.startsWith(chiave);
                });

                const esportaRegistroExcelLocal = async () => {
                  if (datiFiltrati.length === 0) {
                    mostraAlert('', t('nessunDatoDaEsportare', lang));
                    return;
                  }
                  setEsportazioneInCorso(true);
                  try {
                    const righe = datiFiltrati.map(r => ({
                      [t('data', lang)]: formattaDataOra(r.timestamp, lang),
                      [t('utente', lang)]: r.userName || r.userEmail,
                      'Tipo': tipiEtichette[r.tipo] || r.tipo,
                      'Dettaglio': r.dettaglio
                    }));
                    const chiave = filtroModalitaRegistro === 'mensile' ? filtroMeseRegistro : filtroAnnoRegistro;
                    const nomeFile = `registro_attivita_${chiave.replace(/[^0-9A-Za-z_-]/g, '')}.xlsx`;
                    await scriviECondividiExcel(nomeFile, righe);
                    mostraAlert('', t('esportazioneCompletata', lang, righe.length));
                  } catch (e) {
                    console.error('Errore esportazione registro:', e);
                    mostraAlert(t('errore', lang), t('erroreEsportazione', lang));
                  } finally {
                    setEsportazioneInCorso(false);
                  }
                };

                return (
                  <>
                  <View style={styles.resetPanelCard}>
                    <Text style={[styles.aulaTitle, { color: colors.accento, marginBottom: 14 }]}>{t('registroAttivita', lang)}</Text>

                    <Text style={[styles.label, { marginBottom: 10 }]}>{lang === 'ar' ? 'تصفية حسب نوع الإجراء:' : 'Filtra per tipo di azione:'}</Text>
                    <TouchableOpacity accessibilityRole="button" style={styles.dropdownTrigger} onPress={() => setFiltroTipoRegistroDropdownAperto(true)}>
                      <Text style={styles.dropdownTriggerText}>{filtroTipoRegistro === 'Tutte' ? t('tutte', lang) : (tipiEtichette[filtroTipoRegistro] || filtroTipoRegistro)}</Text>
                      <Text style={styles.dropdownArrow}>▼</Text>
                    </TouchableOpacity>
                    <Modal visible={filtroTipoRegistroDropdownAperto} animationType="fade" transparent onRequestClose={() => setFiltroTipoRegistroDropdownAperto(false)}>
                      <TouchableOpacity style={styles.modalOverlay} activeOpacity={1} onPress={() => setFiltroTipoRegistroDropdownAperto(false)}>
                        <View style={styles.dropdownOptionsList}>
                          <ScrollView style={{ maxHeight: 400 }}>
                            <TouchableOpacity accessibilityRole="button" style={[styles.dropdownOption, filtroTipoRegistro === 'Tutte' && styles.dropdownOptionActive]} onPress={() => { setFiltroTipoRegistro('Tutte'); setFiltroTipoRegistroDropdownAperto(false); }}>
                              <Text style={[styles.dropdownOptionText, filtroTipoRegistro === 'Tutte' && styles.dropdownOptionTextActive]}>{t('tutte', lang)}</Text>
                            </TouchableOpacity>
                            {Object.keys(TIPI_REGISTRO).map(key => {
                              const tipo = TIPI_REGISTRO[key];
                              const etichetta = tipiEtichette[tipo] || tipo;
                              const attivo = filtroTipoRegistro === tipo;
                              return (
                                <TouchableOpacity accessibilityRole="button" key={tipo} style={[styles.dropdownOption, attivo && styles.dropdownOptionActive]} onPress={() => { setFiltroTipoRegistro(tipo); setFiltroTipoRegistroDropdownAperto(false); }}>
                                  <Text style={[styles.dropdownOptionText, attivo && styles.dropdownOptionTextActive]}>{etichetta}</Text>
                                </TouchableOpacity>
                              );
                            })}
                          </ScrollView>
                        </View>
                      </TouchableOpacity>
                    </Modal>

                    <Text style={[styles.label, { marginTop: 14, marginBottom: 10 }]}>{t('selezionaModalitaReset', lang)}</Text>
                    <View style={{ flexDirection: 'row', gap: 10, marginBottom: 16, flexWrap: 'wrap' }}>
                      <TouchableOpacity accessibilityRole="button" style={[styles.tabButton, filtroModalitaRegistro === 'mensile' && styles.tabButtonActive]} onPress={() => setFiltroModalitaRegistro('mensile')}>
                        <Text style={[styles.tabButtonText, filtroModalitaRegistro === 'mensile' && styles.tabButtonTextActive]}>{t('mensile', lang)}</Text>
                      </TouchableOpacity>
                      <TouchableOpacity accessibilityRole="button" style={[styles.tabButton, filtroModalitaRegistro === 'annuale' && styles.tabButtonActive]} onPress={() => setFiltroModalitaRegistro('annuale')}>
                        <Text style={[styles.tabButtonText, filtroModalitaRegistro === 'annuale' && styles.tabButtonTextActive]}>{t('annuale', lang)}</Text>
                      </TouchableOpacity>
                    </View>

                    {filtroModalitaRegistro === 'mensile' ? (
                      <View style={{ marginBottom: 16 }}>
                        <Text style={[styles.label, { marginBottom: 10 }]}>{t('selezionaMese', lang)}</Text>
                        <TouchableOpacity accessibilityRole="button" style={styles.dropdownTrigger} onPress={() => setFiltroMeseRegistroDropdownAperto(true)}>
                          <Text style={styles.dropdownTriggerText}>{formattaMeseAnno(filtroMeseRegistro, lang)}</Text>
                          <Text style={styles.dropdownArrow}>▼</Text>
                        </TouchableOpacity>
                        <Modal visible={filtroMeseRegistroDropdownAperto} animationType="fade" transparent onRequestClose={() => setFiltroMeseRegistroDropdownAperto(false)}>
                          <TouchableOpacity style={styles.modalOverlay} activeOpacity={1} onPress={() => setFiltroMeseRegistroDropdownAperto(false)}>
                            <View style={styles.dropdownOptionsList}>
                              <ScrollView style={{ maxHeight: 400 }}>
                                {['01','02','03','04','05','06','07','08','09','10','11','12'].map((m) => {
                                  const annoCorrente = filtroMeseRegistro.split('-')[0] || String(new Date().getFullYear());
                                  const ym = `${annoCorrente}-${m}`;
                                  const attivo = filtroMeseRegistro === ym;
                                  return (
                                    <TouchableOpacity accessibilityRole="button" key={ym} style={[styles.dropdownOption, attivo && styles.dropdownOptionActive]} onPress={() => { setFiltroMeseRegistro(ym); setFiltroMeseRegistroDropdownAperto(false); }}>
                                      <Text style={[styles.dropdownOptionText, attivo && styles.dropdownOptionTextActive]}>{formattaMeseAnno(ym, lang)}</Text>
                                    </TouchableOpacity>
                                  );
                                })}
                              </ScrollView>
                            </View>
                          </TouchableOpacity>
                        </Modal>
                      </View>
                    ) : (
                      <View style={{ marginBottom: 16 }}>
                        <Text style={[styles.label, { marginBottom: 10 }]}>{t('selezionaAnno', lang)}</Text>
                        <TextInput accessibilityLabel="2026" style={styles.input} placeholder="2026" placeholderTextColor={colors.placeholder} keyboardType="numeric" value={filtroAnnoRegistro} onChangeText={setFiltroAnnoRegistro} />
                      </View>
                    )}

                    <TouchableOpacity accessibilityRole="button" style={[styles.primaryButton, { backgroundColor: colors.primary, opacity: esportazioneInCorso ? 0.6 : 1, marginBottom: 16 }]} onPress={esportaRegistroExcelLocal} disabled={esportazioneInCorso}>
                      {esportazioneInCorso ? <ActivityIndicator color="#FFFFFF" /> : <Text style={[styles.buttonText, { color: '#FFFFFF' }]}>📊 Esporta Excel</Text>}
                    </TouchableOpacity>

                    {datiFiltrati.length === 0 ? (
                      <Text style={styles.infoText}>{t('nessunaAttivita', lang)}</Text>
                    ) : (
                      /* minWidth:'100%' su entrambe le piattaforme (non più 380 fisso su web/iOS): la
                         tabella usa tutto lo spazio disponibile. Su Android il testo va a capo invece
                         di troncare con "…" (stesso pattern della lista Utenti e di Manutenzione). */
                      <ScrollView horizontal={Platform.OS !== 'android'} showsHorizontalScrollIndicator={true} style={styles.tableScrollWrap}>
                        <View style={[styles.tableCard, styles.tableCardScrollable, { minWidth: '100%' }]}>
                          <View style={styles.tableHeaderRow}>
                            {Platform.OS !== 'android' && (
                              <Text style={[styles.tableHeaderCell, { flex: 1.3, minWidth: 110 }]}>{t('nome', lang)}</Text>
                            )}
                            <Text style={[styles.tableHeaderCell, { flex: Platform.OS === 'android' ? 1 : 1.6, minWidth: Platform.OS === 'android' ? 90 : 150 }]}>
                              {Platform.OS === 'android' ? 'Utente' : t('email', lang)}
                            </Text>
                            <Text style={[styles.tableHeaderCell, { flex: 1.3, minWidth: 100 }]}>{t('tipoLabel', lang)}</Text>
                          </View>
                          {datiFiltrati.map((r, idx) => (
                            <TouchableOpacity accessibilityRole="button" key={r.id} style={[styles.tableRow, idx % 2 === 1 && styles.tableRowAlt]} onPress={() => setRegistroDettaglio(r)}>
                              {Platform.OS !== 'android' && (
                                <Text style={[styles.tableCell, { flex: 1.3, minWidth: 110 }]} numberOfLines={1}>{r.userName || '-'}</Text>
                              )}
                              <Text style={[styles.tableCell, { flex: Platform.OS === 'android' ? 1 : 1.6, minWidth: Platform.OS === 'android' ? 90 : 150 }]} numberOfLines={Platform.OS === 'android' ? undefined : 1}>
                                {Platform.OS === 'android' ? (r.userName || r.userEmail) : (r.userEmail || '-')}
                              </Text>
                              <Text style={[styles.tableCell, { flex: 1.3, minWidth: 100 }]} numberOfLines={Platform.OS === 'android' ? undefined : 1}>{tipiEtichette[r.tipo] || r.tipo}</Text>
                            </TouchableOpacity>
                          ))}
                        </View>
                      </ScrollView>
                    )}
                  </View>

                  {/* Dettaglio riga Registro Attività (tocco/click su una riga) */}
                  <Modal visible={!!registroDettaglio} animationType="slide" transparent onRequestClose={() => setRegistroDettaglio(null)}>
                    <View style={styles.modalOverlay}>
                      <View style={styles.modalContentFixed}>
                        {registroDettaglio && (
                          <>
                            <View style={styles.modalHeaderFixed}>
                              <Text style={styles.modalTitle} numberOfLines={1}>{tipiEtichette[registroDettaglio.tipo] || registroDettaglio.tipo}</Text>
                              <TouchableOpacity accessibilityRole="button" accessibilityLabel={lang === 'ar' ? 'إغلاق' : 'Chiudi'} onPress={() => setRegistroDettaglio(null)}><Text style={styles.closeText}>✕</Text></TouchableOpacity>
                            </View>
                            <ScrollView style={styles.modalBodyScrollable}>
                              <Text style={styles.gestioneListMeta}>{t('data', lang)}: {formattaDataOra(registroDettaglio.timestamp, lang)}</Text>
                              <Text style={[styles.gestioneListMeta, { marginTop: 4 }]}>{t('utente', lang)}: {registroDettaglio.userName || registroDettaglio.userEmail}</Text>
                              <Text style={[styles.gestioneListMeta, { marginTop: 4 }]}>Tipo: {tipiEtichette[registroDettaglio.tipo] || registroDettaglio.tipo}</Text>
                              <Text style={[styles.label, { marginTop: 14 }]}>{t('dettaglioLabel', lang)}</Text>
                              <Text style={styles.gestioneListMeta}>{registroDettaglio.dettaglio}</Text>
                            </ScrollView>
                          </>
                        )}
                      </View>
                    </View>
                  </Modal>
                  </>
                );
              })()}

              {/* Sottovista: Manuali (caricamento manuale amministrativo IT/AR, solo gestore/web) */}
              {impostazioniVista === 'manuali' && canGestireManuali && (
                <View style={styles.resetPanelCard}>
                  <Text style={[styles.aulaTitle, { color: colors.accento, marginBottom: 6 }]}>{t('menuManuali', lang)}</Text>
                  <Text style={[styles.infoTextSmall, { marginBottom: 18, fontSize: 13 }]}>{t('manualiImpostazioniSottotitolo', lang)}</Text>

                  {[{ chiave: 'it', titolo: t('manualiTitoloIt', lang) }, { chiave: 'ar', titolo: t('manualiTitoloAr', lang) }].map(({ chiave: linguaManuale, titolo }) => {
                    const meta = manualiMeta[linguaManuale];
                    const statoCorrente = manualiStato[linguaManuale];
                    return (
                      <View key={linguaManuale} style={[styles.manualeUploadRow, { borderColor: colors.border }]}>
                        <View style={{ flex: 1 }}>
                          <Text style={[styles.label, { marginBottom: 4 }]}>{titolo}</Text>
                          {meta === undefined && <Text style={styles.infoTextSmall}>{t('manualiVerificaCaricamento', lang)}</Text>}
                          {meta === false && <Text style={styles.infoTextSmall}>{t('manualiNessunFileCaricato', lang)}</Text>}
                          {meta && <Text style={styles.infoTextSmall}>{t('manualiUltimoAggiornamento', lang, formattaDataOra(meta.updatedAt, lang))}</Text>}
                          {statoCorrente === 'success' && <Text style={[styles.infoTextSmall, { color: colors.success, marginTop: 4 }]}>✓ {t('manualiCaricatoConSuccesso', lang)}</Text>}
                          {statoCorrente === 'error' && <Text style={[styles.infoTextSmall, { color: colors.danger, marginTop: 4 }]}>{t('manualiErroreCaricamento', lang)}</Text>}
                        </View>
                        <TouchableOpacity accessibilityRole="button"
                          style={styles.addButton}
                          onPress={() => caricaManuale(linguaManuale)}
                          disabled={statoCorrente === 'uploading'}
                        >
                          {statoCorrente === 'uploading'
                            ? <ActivityIndicator color={colors.primaryText} />
                            : <Text style={styles.addButtonText}>{meta ? t('manualiSostituisci', lang) : t('manualiCaricaNuovo', lang)}</Text>}
                        </TouchableOpacity>
                      </View>
                    );
                  })}

                  <EditorVersioneApk db={db} lang={lang as any} colors={colors as any} mostraAlert={mostraAlert} />
                </View>
              )}

              {/* Sottovista: Impostazioni Avanzate */}
              {impostazioniVista === 'avanzate' && (
                <View style={styles.settingsCard}>
                  <Text style={styles.settingsCardTitle}>{t('impostazioniAvanzate', lang)}</Text>
                  <Text style={[styles.infoText, { marginBottom: 12 }]}>
                    {t('impostazioniAvanzateDescrizione', lang)}
                  </Text>

                  {utentiLista.filter(u => u.id !== user.uid).length === 0 ? (
                    <Text style={styles.infoText}>{t('nessunAltroUtente', lang)}</Text>
                  ) : Platform.OS === 'web' ? (
                    /* Colonne a flex+minWidth (non più width fissa in px): la tabella cresce con lo
                       spazio disponibile invece di lasciare margine vuoto su schermi larghi. */
                    <ScrollView horizontal showsHorizontalScrollIndicator={true} style={styles.tableScrollWrap}>
                      <View style={[styles.tableCard, styles.tableCardScrollable, { minWidth: '100%' }]}>
                        <View style={styles.tableHeaderRow}>
                          <Text style={[styles.tableHeaderCell, { flex: 1.6, minWidth: 160 }]}>{t('nome', lang)}</Text>
                          <Text style={[styles.tableHeaderCell, { flex: 2.9, minWidth: 290 }]}>{t('email', lang)}</Text>
                          <Text style={[styles.tableHeaderCell, styles.permTableHeaderCellCenter, { flex: 1.7, minWidth: 170 }]}>{t('ruolo', lang)}</Text>
                          <Text style={[styles.tableHeaderCell, styles.permTableHeaderCellCenter, { flex: 1, minWidth: 100 }]}>{t('azioni', lang)}</Text>
                        </View>
                        {utentiLista.filter(u => u.id !== user.uid).map((u, idx) => {
                          const hasOverrides = u.permessiSovrascritti && Object.keys(u.permessiSovrascritti).length > 0;
                          return (
                            <View key={u.id} style={[styles.tableRow, idx % 2 === 1 && styles.tableRowAlt]}>
                              <Text style={[styles.tableCell, { flex: 1.6, minWidth: 160 }]} numberOfLines={2}>{u.nome}</Text>
                              <Text style={[styles.tableCell, { flex: 2.9, minWidth: 290 }]} numberOfLines={1}>{u.email}</Text>
                              <Text style={[styles.tableCell, { textAlign: 'center' }, { flex: 1.7, minWidth: 170 }]} numberOfLines={1}>{etichettaRuolo(u.role, lang)}</Text>
                              <View style={{ flex: 1, minWidth: 100, alignItems: 'center' }}>
                                <TouchableOpacity accessibilityRole="button"
                                  style={[styles.smallEditBtn, { backgroundColor: hasOverrides ? colors.success : colors.primary }]}
                                  onPress={() => {
                                    setUtentePermessiTarget(u);
                                    const basePermessi = permessiBaseDiRuolo(u.role);
                                    const overrides = u.permessiSovrascritti || {};
                                    setPermessiModifica({ ...basePermessi, ...overrides });
                                  }}
                                >
                                  <Text style={[styles.btnText, { color: '#FFF' }]}>
                                    {hasOverrides ? t('modificaBreve', lang) : t('impostaBreve', lang)}
                                  </Text>
                                </TouchableOpacity>
                              </View>
                            </View>
                          );
                        })}
                      </View>
                    </ScrollView>
                  ) : (
                    // ---- Versione Android: righe compatte (Nome + Ruolo), con "Apri" per Email e Azioni ----
                    <View>
                      <Text style={[styles.compactHintText, isRTL && { textAlign: 'right' }]}>
                        {t('toccaPerDettagli', lang)}
                      </Text>
                      <View style={styles.excelTable}>
                        {utentiLista.filter(u => u.id !== user.uid).map((u, idx, arr) => {
                          const hasOverrides = u.permessiSovrascritti && Object.keys(u.permessiSovrascritti).length > 0;
                          const espansa = !!righeEspansePermessiAvanzati[u.id];
                          return (
                            <View key={u.id} style={[idx % 2 === 0 ? styles.excelRowEven : styles.excelRowOdd, idx !== arr.length - 1 && { borderBottomWidth: 1, borderColor: colors.surface }]}>
                              <TouchableOpacity accessibilityRole="button"
                                style={styles.compactUserRow}
                                onPress={() => setRigheEspansePermessiAvanzati(prev => ({ ...prev, [u.id]: !prev[u.id] }))}
                              >
                                <View style={{ flex: 1 }}>
                                  {/* Senza limite di righe: un nome lungo va a capo invece di troncare con "…". */}
                                  <Text style={[styles.compactUserName, isRTL && { textAlign: 'right' }]}>{u.nome}</Text>
                                  <Text style={[styles.compactUserEmail, isRTL && { textAlign: 'right' }]} numberOfLines={1}>{etichettaRuolo(u.role, lang)}</Text>
                                </View>
                                <Text style={styles.compactUserExpandIcon}>{espansa ? '▲' : '▼'}</Text>
                              </TouchableOpacity>
                              {espansa && (
                                <View style={[styles.compactUserDetails, isRTL && { alignItems: 'flex-end' }]}>
                                  <Text style={[styles.compactUserDetailRow, isRTL && { textAlign: 'right' }]} numberOfLines={2}>
                                    {t('email', lang)}: {u.email}
                                  </Text>
                                  <TouchableOpacity accessibilityRole="button"
                                    style={[styles.smallEditBtn, { backgroundColor: hasOverrides ? colors.success : colors.primary, alignSelf: isRTL ? 'flex-end' : 'flex-start', marginTop: 8 }]}
                                    onPress={() => {
                                      setUtentePermessiTarget(u);
                                      const basePermessi = permessiBaseDiRuolo(u.role);
                                      const overrides = u.permessiSovrascritti || {};
                                      setPermessiModifica({ ...basePermessi, ...overrides });
                                    }}
                                  >
                                    <Text style={[styles.btnText, { color: '#FFF' }]}>
                                      {hasOverrides ? t('modificaBreve', lang) : t('impostaBreve', lang)}
                                    </Text>
                                  </TouchableOpacity>
                                </View>
                              )}
                            </View>
                          );
                        })}
                      </View>
                    </View>
                  )}
                </View>
              )}

              {/* Sottovista: PROFILI (NUOVA) */}
              {impostazioniVista === 'profili' && canVedereProfili && (() => {
                // Stato locale per i filtri (già definito globalmente)
                // e per la modifica profilo (già definito)
                return (
                  <View style={[styles.settingsCard, Platform.OS === 'web' && { maxWidth: 1100 }]}>
                    <Text style={styles.settingsCardTitle}>{t('profili', lang)}</Text>
                    <Text style={[styles.infoText, { marginTop: -4, marginBottom: 12 }]}>{t('notaClicRigaProfilo', lang)}</Text>

                    {/* Filtri */}
                    <TextInput accessibilityLabel={t('filtraNomeEmail', lang)}
                      style={[styles.input, { marginBottom: 8 }]}
                      placeholder={t('filtraNomeEmail', lang)}
                      placeholderTextColor={colors.placeholder}
                      value={filtriProfili.ricerca}
                      onChangeText={(text) => setFiltriProfili(prev => ({ ...prev, ricerca: text }))}
                    />

                    <Text style={[styles.label, { marginBottom: 4, fontSize: 12 }]}>{t('filtraRuolo', lang)}</Text>
                    <TouchableOpacity accessibilityRole="button" style={[styles.dropdownTrigger, { marginBottom: 12 }]} onPress={() => setFiltroRuoloProfiliDropdownAperto(true)}>
                      <Text style={styles.dropdownTriggerText}>{filtriProfili.ruolo === 'tutti' ? t('tutte', lang) : etichettaRuolo(filtriProfili.ruolo, lang)}</Text>
                      <Text style={styles.dropdownArrow}>▼</Text>
                    </TouchableOpacity>
                    <Modal visible={filtroRuoloProfiliDropdownAperto} animationType="fade" transparent onRequestClose={() => setFiltroRuoloProfiliDropdownAperto(false)}>
                      <TouchableOpacity style={styles.modalOverlay} activeOpacity={1} onPress={() => setFiltroRuoloProfiliDropdownAperto(false)}>
                        <View style={[styles.dropdownOptionsList, { maxHeight: '75%' }]}>
                          <ScrollView>
                            <TouchableOpacity accessibilityRole="button" style={[styles.dropdownOption, filtriProfili.ruolo === 'tutti' && styles.dropdownOptionActive]} onPress={() => { setFiltriProfili(prev => ({ ...prev, ruolo: 'tutti' })); setFiltroRuoloProfiliDropdownAperto(false); }}>
                              <Text style={[styles.dropdownOptionText, filtriProfili.ruolo === 'tutti' && styles.dropdownOptionTextActive]}>{t('tutte', lang)}</Text>
                            </TouchableOpacity>
                            {RUOLI_TUTTI.filter((r) => r !== 'gestore' || userRole === 'gestore').map(r => {
                              const attivo = filtriProfili.ruolo === r;
                              return (
                                <TouchableOpacity accessibilityRole="button" key={r} style={[styles.dropdownOption, attivo && styles.dropdownOptionActive]} onPress={() => { setFiltriProfili(prev => ({ ...prev, ruolo: r })); setFiltroRuoloProfiliDropdownAperto(false); }}>
                                  <Text style={[styles.dropdownOptionText, attivo && styles.dropdownOptionTextActive]}>{etichettaRuolo(r, lang)}</Text>
                                </TouchableOpacity>
                              );
                            })}
                          </ScrollView>
                        </View>
                      </TouchableOpacity>
                    </Modal>

                    <TouchableOpacity accessibilityRole="button" style={[styles.smallEditBtn, { alignSelf: 'flex-start', marginBottom: 12 }]} onPress={() => setFiltriProfili({ ricerca: '', ruolo: 'tutti', classe: 'tutte', annoScolastico: 'tutti' })}>
                      <Text style={[styles.btnText, { color: '#FFF' }]}>{t('reimpostaFiltri', lang)}</Text>
                    </TouchableOpacity>

                    {/* Profili: lista di dati */}
                    {utentiProfiliFiltrati.length === 0 ? (
                      <Text style={styles.infoText}>{t('nessunProfilo', lang)}</Text>
                    ) : Platform.OS === 'web' ? (
                      /* --- WEB: tabella allargata, colonne ben distanziate --- */
                      <ScrollView horizontal showsHorizontalScrollIndicator={true} style={styles.tableScrollWrap}>
                        {/* minWidth:'100%': su schermi larghi la tabella riempie lo spazio disponibile
                            invece di restare bloccata alla larghezza minima delle colonne. */}
                        <View style={[styles.tableCard, { minWidth: '100%' }]}>
                          <View style={styles.tableHeaderRow}>
                            <Text style={[styles.tableHeaderCell, { minWidth: 200, flex: 1.6 }]}>{t('nome', lang)}</Text>
                            <Text style={[styles.tableHeaderCell, { minWidth: 260, flex: 2 }]}>{t('email', lang)}</Text>
                            <Text style={[styles.tableHeaderCell, { minWidth: 160, flex: 1.2 }]}>{t('ruolo', lang)}</Text>
                            <Text style={[styles.tableHeaderCell, { minWidth: 100, flex: 0.8 }]}>{t('classe', lang)}</Text>
                            <Text style={[styles.tableHeaderCell, { minWidth: 90, flex: 0.7 }]}>{t('eta', lang)}</Text>
                            {canModificareProfili && (
                              <Text style={[styles.tableHeaderCell, { minWidth: 130, flex: 1 }]}>{t('dataScadenza', lang)}</Text>
                            )}
                          </View>
                          {utentiProfiliFiltrati.map((u, idx) => (
                            <TouchableOpacity accessibilityRole="button"
                              key={u.id}
                              style={[styles.tableRow, idx % 2 === 1 && styles.tableRowAlt]}
                              onPress={() => {
                                setUtenteProfiloModifica(u);
                                setProfiloModificaDati({
                                  nome: u.nome || '',
                                  annoScolastico: u.annoScolastico || '',
                                  classe: u.classe || '',
                                  dataNascita: u.dataNascita || '',
                                  dataScadenza: u.dataScadenza || ''
                                });
                              }}
                            >
                              <Text style={[styles.tableCell, { minWidth: 200, flex: 1.6 }]} numberOfLines={1}>{u.nome}</Text>
                              <Text style={[styles.tableCell, { minWidth: 260, flex: 2 }]} numberOfLines={1}>{u.email}</Text>
                              <Text style={[styles.tableCell, { minWidth: 160, flex: 1.2 }]} numberOfLines={1}>{etichettaRuolo(u.role, lang)}{u.rolePersonalizzato ? ` (${u.rolePersonalizzato})` : ''}</Text>
                              <Text style={[styles.tableCell, { minWidth: 100, flex: 0.8 }]}>{u.classe || '—'}</Text>
                              <Text style={[styles.tableCell, { minWidth: 90, flex: 0.7 }]}>{u.dataNascita ? calcolaEta(u.dataNascita) : '—'}</Text>
                              {canModificareProfili && (
                                <Text style={[styles.tableCell, { minWidth: 130, flex: 1 }]}>{u.dataScadenza ? formattaDataOra(u.dataScadenza, lang) : '—'}</Text>
                              )}
                            </TouchableOpacity>
                          ))}
                        </View>
                      </ScrollView>
                    ) : (
                      /* --- ANDROID/iOS: elenco di schede verticali (più leggibile di una tabella con scroll orizzontale) --- */
                      <View>
                        {utentiProfiliFiltrati.map((u) => (
                          <TouchableOpacity accessibilityRole="button"
                            key={u.id}
                            style={styles.profiloCardMobile}
                            onPress={() => {
                              setUtenteProfiloModifica(u);
                              setProfiloModificaDati({
                                nome: u.nome || '',
                                annoScolastico: u.annoScolastico || '',
                                classe: u.classe || '',
                                dataNascita: u.dataNascita || '',
                                dataScadenza: u.dataScadenza || ''
                              });
                            }}
                          >
                            <Text style={styles.profiloCardMobileNome} numberOfLines={1}>{u.nome}</Text>
                            <Text style={styles.profiloCardMobileEmail} numberOfLines={1}>{u.email}</Text>

                            <View style={styles.profiloCardMobileRow}>
                              <Text style={styles.profiloCardMobileLabel}>{t('ruolo', lang)}</Text>
                              <Text style={styles.profiloCardMobileValue} numberOfLines={1}>{etichettaRuolo(u.role, lang)}{u.rolePersonalizzato ? ` (${u.rolePersonalizzato})` : ''}</Text>
                            </View>
                            <View style={styles.profiloCardMobileRow}>
                              <Text style={styles.profiloCardMobileLabel}>{t('classe', lang)}</Text>
                              <Text style={styles.profiloCardMobileValue}>{u.classe || '—'}</Text>
                            </View>
                            <View style={styles.profiloCardMobileRow}>
                              <Text style={styles.profiloCardMobileLabel}>{t('eta', lang)}</Text>
                              <Text style={styles.profiloCardMobileValue}>{u.dataNascita ? calcolaEta(u.dataNascita) : '—'}</Text>
                            </View>
                            {canModificareProfili && (
                              <View style={[styles.profiloCardMobileRow, { borderBottomWidth: 0 }]}>
                                <Text style={styles.profiloCardMobileLabel}>{t('dataScadenza', lang)}</Text>
                                <Text style={styles.profiloCardMobileValue}>{u.dataScadenza ? formattaDataOra(u.dataScadenza, lang) : '—'}</Text>
                              </View>
                            )}
                          </TouchableOpacity>
                        ))}
                      </View>
                    )}
                  </View>
                );
              })()}

              </Pressable>
            </ScrollView>
          );
        })()}

        {/* ==========================================================
            BARRA DI NAVIGAZIONE INFERIORE (telefono)
            ========================================================== */}
        {schermoStretto && (
          <View style={[styles.bottomTabBar, { paddingBottom: Math.max(insets.bottom, 8) + 10 }]}>
            <TouchableOpacity accessibilityRole="button" style={styles.bottomTabItem} onPress={() => { setVistaAttiva('home'); setSezioneSelezionata(null); }}>
              <Ionicons name={vistaAttiva === 'home' ? 'home' : 'home-outline'} size={22} color={vistaAttiva === 'home' ? colors.accento : colors.textMuted} />
              <Text style={[styles.bottomTabLabel, vistaAttiva === 'home' && styles.bottomTabLabelActive]} numberOfLines={1}>{t('navHome', lang)}</Text>
            </TouchableOpacity>
            {!canApprovarePrenotazioni && (
              <TouchableOpacity accessibilityRole="button" style={styles.bottomTabItem} onPress={() => setVistaAttiva('calendario')}>
                <Ionicons name={vistaAttiva === 'calendario' ? 'calendar' : 'calendar-outline'} size={22} color={vistaAttiva === 'calendario' ? colors.accento : colors.textMuted} />
                <Text style={[styles.bottomTabLabel, vistaAttiva === 'calendario' && styles.bottomTabLabelActive]} numberOfLines={1}>{t('navCalendario', lang)}</Text>
              </TouchableOpacity>
            )}
            {canApprovarePrenotazioni && (
              <TouchableOpacity accessibilityRole="button" style={styles.bottomTabItem} onPress={() => setVistaAttiva('gestione')}>
                <Ionicons name={vistaAttiva === 'gestione' ? 'clipboard' : 'clipboard-outline'} size={22} color={vistaAttiva === 'gestione' ? colors.accento : colors.textMuted} />
                <Text style={[styles.bottomTabLabel, vistaAttiva === 'gestione' && styles.bottomTabLabelActive]} numberOfLines={1}>{t('navGestione', lang)}</Text>
              </TouchableOpacity>
            )}
            <TouchableOpacity accessibilityRole="button" style={styles.bottomTabItem} onPress={() => setVistaAttiva('manutenzione')}>
              <Ionicons name={vistaAttiva === 'manutenzione' ? 'construct' : 'construct-outline'} size={22} color={vistaAttiva === 'manutenzione' ? colors.accento : colors.textMuted} />
              <Text style={[styles.bottomTabLabel, vistaAttiva === 'manutenzione' && styles.bottomTabLabelActive]} numberOfLines={1}>{t('navManutenzione', lang)}</Text>
            </TouchableOpacity>
            {/* "Aula Studio" è stata spostata come voce nella Home: vedi styles.cardGrid in VISTA HOME. */}
            <TouchableOpacity accessibilityRole="button" style={styles.bottomTabItem} onPress={() => setVistaAttiva('impostazioni')}>
              <Ionicons name={vistaAttiva === 'impostazioni' ? 'settings' : 'settings-outline'} size={22} color={vistaAttiva === 'impostazioni' ? colors.accento : colors.textMuted} />
              <Text style={[styles.bottomTabLabel, vistaAttiva === 'impostazioni' && styles.bottomTabLabelActive]} numberOfLines={1}>{t('navImpostazioni', lang)}</Text>
            </TouchableOpacity>
          </View>
        )}
      </View>

      {/* ==========================================================
          MODALI PRINCIPALI (PRENOTAZIONE, AULA, BLOCCO, UTENTI, PERMESSI, PROFILI)
          ========================================================== */}

      {/* Modale Prenotazione */}
      <Modal visible={aulaInPrenotazione !== null} animationType="slide" transparent onRequestClose={chiudiModalePrenotazione}>
        <View style={styles.modalOverlay}>
          <View style={styles.modalContentFixed}>
            <View style={styles.modalHeaderFixed}>
              <Text style={styles.modalTitle}>{t('prenota', lang)} {risolviNomeAula(aulaInPrenotazione?.nome, lang)}</Text>
              <TouchableOpacity accessibilityRole="button" accessibilityLabel={lang === 'ar' ? 'إغلاق' : 'Chiudi'} onPress={chiudiModalePrenotazione}><Text style={styles.closeText}>✕</Text></TouchableOpacity>
            </View>

            <ScrollView
              style={styles.modalBodyScrollable}
              contentContainerStyle={{ paddingBottom: 12 }}
              keyboardShouldPersistTaps="handled"
              nestedScrollEnabled
            >
              <Text style={styles.label}>{t('dataMaxMesi', lang, MESI_MASSIMI_PRENOTAZIONE)}</Text>

              {Platform.OS === 'web' ? (
                <input
                  type="date"
                  value={dataPrenotazione}
                  min={dataLocale()}
                  max={dataLocale(maxCalendarDate)}
                  onChange={onChangeDateWeb}
                  style={webDateInputStyle}
                />
              ) : (
                <>
                  <TouchableOpacity accessibilityRole="button" style={styles.datePickerButton} onPress={() => setShowDatePicker(true)}>
                    <Text style={styles.datePickerButtonText}>📅 {dataPrenotazione}</Text>
                  </TouchableOpacity>
                  {showDatePicker && (
                    <DateTimePicker
                      value={dataPrenotazioneObj}
                      mode="date"
                      display={Platform.OS === 'ios' ? 'inline' : 'default'}
                      minimumDate={new Date()}
                      maximumDate={maxCalendarDate}
                      onChange={onChangeDate}
                    />
                  )}
                </>
              )}

              <TouchableOpacity accessibilityRole="button" style={styles.checkboxRow} onPress={() => setRipeti(!ripeti)}>
                <View style={[styles.checkboxBox, ripeti && styles.checkboxBoxChecked]}>
                  {ripeti && <Text style={styles.checkboxCheckmark}>✓</Text>}
                </View>
                <Text style={styles.checkboxLabel}>{t('ripetiSettimanalmente', lang)}</Text>
              </TouchableOpacity>

              {ripeti && (
                <View style={{ marginBottom: 8 }}>
                  <Text style={styles.label}>{t('finoAl', lang)}</Text>
                  {Platform.OS === 'web' ? (
                    <input
                      type="date"
                      value={dataFineRipetizione}
                      min={dataPrenotazione}
                      max={dataLocale(maxCalendarDateRipetizione)}
                      onChange={onChangeDateFineWeb}
                      style={webDateInputStyle}
                    />
                  ) : (
                    <>
                      <TouchableOpacity accessibilityRole="button" style={styles.datePickerButton} onPress={() => setShowDatePickerFine(true)}>
                        <Text style={styles.datePickerButtonText}>📅 {dataFineRipetizione || '—'}</Text>
                      </TouchableOpacity>
                      {showDatePickerFine && (
                        <DateTimePicker
                          value={dataFineRipetizioneObj}
                          mode="date"
                          display={Platform.OS === 'ios' ? 'inline' : 'default'}
                          minimumDate={dataPrenotazioneObj}
                          maximumDate={maxCalendarDateRipetizione}
                          onChange={onChangeDateFine}
                        />
                      )}
                    </>
                  )}
                  {Boolean(dataFineRipetizione) && dataFineRipetizione > dataPrenotazione && (
                    <Text style={styles.ripetizioneRiepilogo}>
                      {t('ripetizioneRiepilogo', lang, generaDateRipetizione(dataPrenotazione, dataFineRipetizione).length, nomeGiornoSettimana(dataPrenotazione, lang))}
                    </Text>
                  )}
                  {Boolean(dataFineRipetizione) && dataFineRipetizione > limiteNormaleStr && (
                    <View style={styles.avvisoSpeciale}>
                      <Text style={styles.avvisoSpecialeTesto}>{t('avvisoAutorizzazioneSpeciale', lang)}</Text>
                    </View>
                  )}
                </View>
              )}

              <Text style={styles.label}>{t('fasceOrarie', lang)}</Text>
              <View style={styles.fasceGrid}>
                {FASCE_ORARIE.map(fascia => {
                  const occupata = prenotazioni.some((p) => p.aulaId === aulaInPrenotazione?.id && p.data === dataPrenotazione && p.stato !== 'Rifiutata' && fasceSovrapposte(p.fasce, [fascia]));
                  const orarioFineFascia = fascia.split('-')[1];
                  const oraAttualeStr = new Date().toTimeString().slice(0, 5);
                  const passata = !occupata && dataPrenotazione === oggiStr && orarioFineFascia <= oraAttualeStr;
                  const selezionata = fasceSelezionate.includes(fascia);
                  return (
                    <TouchableOpacity accessibilityRole="button"
                      key={fascia}
                      disabled={occupata || passata}
                      style={[
                        styles.fasciaChip,
                        selezionata && styles.fasciaSelected,
                        occupata && styles.fasciaOccupata,
                        passata && styles.fasciaPassata
                      ]}
                      onPress={() => toggleFascia(fascia)}
                    >
                      <Text style={[styles.fasciaText, selezionata && styles.fasciaTextSelected, (occupata || passata) && styles.fasciaTextDisabilitata]}>
                        {occupata ? '🔒 ' : passata ? '🕐 ' : ''}{numArabo(fascia, lang)}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>

              <View style={{ flexDirection: 'row', gap: 16, marginBottom: 14, flexWrap: 'wrap' }}>
                <Text style={styles.infoTextSmall}>🔒 {lang === 'ar' ? 'محجوزة من مستخدم آخر' : 'Occupata da un altro utente'}</Text>
                <Text style={styles.infoTextSmall}>🕐 {lang === 'ar' ? 'الوقت قد مضى' : 'Orario già passato'}</Text>
              </View>

              <Text style={styles.label}>{t('motivoUso', lang)}</Text>
              <TextInput accessibilityLabel={t('motivoObbligatorio', lang)} style={styles.input} placeholder={t('motivoObbligatorio', lang)} placeholderTextColor={colors.placeholder} value={motivo} onChangeText={setMotivo} />

              <Text style={styles.label}>{t('insegnanteRiferimento', lang)}</Text>
              <TextInput accessibilityLabel={t('insegnanteRiferimentoPlaceholder', lang)} style={styles.input} placeholder={t('insegnanteRiferimentoPlaceholder', lang)} placeholderTextColor={colors.placeholder} value={insegnanteRiferimento} onChangeText={setInsegnanteRiferimento} />

              {isSezioneProfessionale && (
                <>
                  <Text style={styles.label}>{t('domandaStudenteIPI', lang)}</Text>
                  <TouchableOpacity accessibilityRole="button" style={styles.checkboxRow} onPress={() => setStudenteIPI('si')}>
                    <View style={[styles.checkboxBox, studenteIPI === 'si' && styles.checkboxBoxChecked]}>
                      {studenteIPI === 'si' && <Text style={styles.checkboxCheckmark}>✓</Text>}
                    </View>
                    <Text style={styles.checkboxLabel}>{t('sonoStudenteIPI', lang)}</Text>
                  </TouchableOpacity>
                  <TouchableOpacity accessibilityRole="button" style={styles.checkboxRow} onPress={() => { setStudenteIPI('no'); setClasse(''); }}>
                    <View style={[styles.checkboxBox, studenteIPI === 'no' && styles.checkboxBoxChecked]}>
                      {studenteIPI === 'no' && <Text style={styles.checkboxCheckmark}>✓</Text>}
                    </View>
                    <Text style={styles.checkboxLabel}>{t('nonSonoStudenteIPI', lang)}</Text>
                  </TouchableOpacity>

                  {studenteIPI === 'si' && (
                    <>
                      <Text style={styles.label}>{t('nomeClasse', lang)}</Text>
                      <TextInput accessibilityLabel={t('classeObbligatoriaCFP', lang)} style={styles.input} placeholder={t('classeObbligatoriaCFP', lang)} placeholderTextColor={colors.placeholder} value={classe} onChangeText={setClasse} />
                    </>
                  )}
                </>
              )}

              <Text style={styles.label}>{t('nomiPartecipanti', lang)}</Text>
              {partecipanti.map((p, idx) => (
                <View key={idx} style={styles.dynamicFieldRow}>
                  <TextInput accessibilityLabel={`Partecipante ${idx + 1}`}
                    style={[styles.input, { flex: 1, marginBottom: 0 }]}
                    placeholder={`Partecipante ${idx + 1}`}
                    placeholderTextColor={colors.placeholder}
                    value={p}
                    onChangeText={(val) => modificaPartecipante(idx, val)}
                  />
                  {partecipanti.length > 1 && (
                    <TouchableOpacity accessibilityRole="button" accessibilityLabel={lang === 'ar' ? 'إغلاق' : 'Chiudi'} style={styles.removeFieldBtn} onPress={() => rimuoviCampoPartecipante(idx)}>
                      <Text style={styles.btnText}>✕</Text>
                    </TouchableOpacity>
                  )}
                </View>
              ))}
              <TouchableOpacity accessibilityRole="button" style={styles.addFieldBtn} onPress={aggiungiCampoPartecipante}>
                <Text style={styles.addFieldBtnText}>{t('aggiungiPartecipante', lang)}</Text>
              </TouchableOpacity>
            </ScrollView>

            <View style={styles.modalFooterFixed}>
              <TouchableOpacity disabled={invioPrenotazione} accessibilityRole="button" style={styles.primaryButton} onPress={inviaPrenotazione}>
                {invioPrenotazione ? <ActivityIndicator color={colors.primaryText} /> : <Text style={styles.buttonText}>{t('confermaPrenotazione', lang)}</Text>}
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* Modale Nuova Sezione */}
      <Modal visible={modalNuovaSezione} animationType="slide" transparent onRequestClose={chiudiModaleNuovaSezione}>
        <View style={styles.modalOverlay}>
          <View style={styles.modalContentFixed}>
            <View style={styles.modalHeaderFixed}>
              <Text style={styles.modalTitle}>{t('aggiungiSezione', lang)}</Text>
              <TouchableOpacity accessibilityRole="button" accessibilityLabel={lang === 'ar' ? 'إغلاق' : 'Chiudi'} onPress={chiudiModaleNuovaSezione}><Text style={styles.closeText}>✕</Text></TouchableOpacity>
            </View>
            <ScrollView style={styles.modalBodyScrollable} keyboardShouldPersistTaps="handled">
              <Text style={styles.label}>{t('nomeNuovaSezione', lang)}</Text>
              <TextInput accessibilityLabel={t('nomeNuovaSezione', lang)} style={[styles.input, { textAlign: isRTL ? 'right' : 'left' }]} placeholder={t('nomeNuovaSezione', lang)} placeholderTextColor={colors.placeholder} value={nuovaSezioneNome} onChangeText={setNuovaSezioneNome} />
              <Text style={styles.label}>{t('nomeNuovaSezioneAr', lang)}</Text>
              <TextInput accessibilityLabel={t('nomeNuovaSezioneAr', lang)} style={[styles.input, { textAlign: 'right' }]} placeholder={t('nomeNuovaSezioneAr', lang)} placeholderTextColor={colors.placeholder} value={nuovaSezioneNomeAr} onChangeText={setNuovaSezioneNomeAr} />
            </ScrollView>
            <View style={styles.modalFooterFixed}>
              <TouchableOpacity accessibilityRole="button" style={styles.primaryButton} onPress={aggiungiSezione}>
                <Text style={styles.buttonText}>{t('aggiungiSezione', lang)}</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* Modale Modifica Sezione */}
      <Modal visible={modalModificaSezione} animationType="slide" transparent onRequestClose={() => setModalModificaSezione(false)}>
        <View style={styles.modalOverlay}>
          <View style={styles.modalContentFixed}>
            <View style={styles.modalHeaderFixed}>
              <Text style={styles.modalTitle}>{t('modificaSezioneTitolo', lang)}</Text>
              <TouchableOpacity accessibilityRole="button" accessibilityLabel={lang === 'ar' ? 'إغلاق' : 'Chiudi'} onPress={() => setModalModificaSezione(false)}><Text style={styles.closeText}>✕</Text></TouchableOpacity>
            </View>
            <ScrollView style={styles.modalBodyScrollable} keyboardShouldPersistTaps="handled">
              <Text style={styles.label}>{t('nomeSezioneLabel', lang)}</Text>
              <TextInput accessibilityLabel="es. Scuola Professionale" style={styles.input} placeholder="es. Scuola Professionale" placeholderTextColor={colors.placeholder} value={nomeSezioneInModifica} onChangeText={setNomeSezioneInModifica} />
              <Text style={styles.label}>{t('nomeSezioneAr', lang)}</Text>
              <TextInput accessibilityLabel={t('nomeNuovaSezioneAr', lang)} style={[styles.input, { textAlign: 'right' }]} placeholder={t('nomeNuovaSezioneAr', lang)} placeholderTextColor={colors.placeholder} value={nomeSezioneInModificaAr} onChangeText={setNomeSezioneInModificaAr} />
            </ScrollView>
            <View style={styles.modalFooterFixed}>
              <TouchableOpacity accessibilityRole="button" style={styles.primaryButton} onPress={salvaSezioneModificata}>
                <Text style={styles.buttonText}>{t('salvaModifiche', lang)}</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* Modale Nuova Aula / Modifica Aula */}
      <Modal visible={modalNuovaAula} animationType="slide" transparent onRequestClose={() => setModalNuovaAula(false)}>
        <View style={styles.modalOverlay}>
          <View style={styles.modalContentFixed}>
            <View style={styles.modalHeaderFixed}>
              <Text style={styles.modalTitle}>{aulaInModifica ? t('modificaAula', lang) : t('nuovaAula', lang)} — {risolviNomeSezione(sezioneSelezionata, lang)}</Text>
              <TouchableOpacity accessibilityRole="button" accessibilityLabel={lang === 'ar' ? 'إغلاق' : 'Chiudi'} onPress={() => setModalNuovaAula(false)}><Text style={styles.closeText}>✕</Text></TouchableOpacity>
            </View>
            <ScrollView style={styles.modalBodyScrollable} keyboardShouldPersistTaps="handled">
              <Text style={styles.label}>{t('nomeAula', lang)}:</Text>
              <TextInput accessibilityLabel={t('nomeAula', lang)} style={styles.input} placeholder={t('nomeAula', lang)} placeholderTextColor={colors.placeholder} value={nomeNuovaAula} onChangeText={setNomeNuovaAula} />
              <Text style={styles.label}>{t('nomeAulaAr', lang)}</Text>
              <TextInput accessibilityLabel={t('nomeAulaArPlaceholder', lang)} style={[styles.input, { textAlign: 'right' }]} placeholder={t('nomeAulaArPlaceholder', lang)} placeholderTextColor={colors.placeholder} value={nomeNuovaAulaAr} onChangeText={setNomeNuovaAulaAr} />
              <Text style={styles.label}>{t('capienza', lang)}:</Text>
              <TextInput accessibilityLabel={t('capienza', lang)} style={styles.input} placeholder={t('capienza', lang)} placeholderTextColor={colors.placeholder} keyboardType="numeric" value={capienzaNuovaAula} onChangeText={setCapienzaNuovaAula} />
              {sezioneProfessionaleSel && (
                <>
                  <TouchableOpacity accessibilityRole="button" style={[styles.checkboxRow, { marginTop: 14 }]} onPress={() => setPassaATevtNuovaAula(!passaATevtNuovaAula)}>
                    <View style={[styles.checkboxBox, passaATevtNuovaAula && styles.checkboxBoxChecked]}>
                      {passaATevtNuovaAula && <Text style={styles.checkboxCheckmark}>✓</Text>}
                    </View>
                    <Text style={styles.checkboxLabel}>{t('passaATevtDopo16', lang)}</Text>
                  </TouchableOpacity>
                  <Text style={{ color: colors.textMuted, fontSize: 12, marginTop: 4 }}>{t('passaATevtSpiegazione', lang)}</Text>
                </>
              )}
            </ScrollView>
            <View style={styles.modalFooterFixed}>
              <TouchableOpacity accessibilityRole="button" style={styles.primaryButton} onPress={salvaAula}>
                <Text style={styles.buttonText}>{aulaInModifica ? t('salvaModifiche', lang) : t('creaAula', lang)}</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* Modale Blocca Aula */}
      <Modal visible={modalBloccoAula} animationType="slide" transparent onRequestClose={chiudiBloccaAula}>
        <View style={styles.modalOverlay}>
          <View style={styles.modalContentFixed}>
            <View style={styles.modalHeaderFixed}>
              <Text style={styles.modalTitle}>{t('bloccaAulaTitolo', lang, aulaDaBloccare?.nome || '')}</Text>
              <TouchableOpacity accessibilityRole="button" accessibilityLabel={lang === 'ar' ? 'إغلاق' : 'Chiudi'} onPress={chiudiBloccaAula}><Text style={styles.closeText}>✕</Text></TouchableOpacity>
            </View>
            <ScrollView style={styles.modalBodyScrollable} keyboardShouldPersistTaps="handled">
              <Text style={[styles.infoTextSmall, { marginBottom: 14 }]}>{t('bloccaAulaSpiegazione', lang)}</Text>
              <Text style={styles.label}>{t('dataInizioBlocco', lang)}</Text>
              {Platform.OS === 'web' ? (
                <input type="date" value={dataInizioBlocco} onChange={onChangeDateBloccoInizioWeb} style={webDateInputStyle} />
              ) : (
                <>
                  <TouchableOpacity accessibilityRole="button" style={styles.datePickerButton} onPress={() => setShowDatePickerBloccoInizio(true)}>
                    <Text style={styles.datePickerButtonText}>📅 {dataInizioBlocco || '—'}</Text>
                  </TouchableOpacity>
                  {showDatePickerBloccoInizio && (
                    <DateTimePicker value={dataInizioBloccoObj} mode="date" display={Platform.OS === 'ios' ? 'inline' : 'default'} onChange={onChangeDateBloccoInizio} />
                  )}
                </>
              )}
              <Text style={styles.label}>{t('dataFineBlocco', lang)}</Text>
              {Platform.OS === 'web' ? (
                <input type="date" value={dataFineBlocco} min={dataInizioBlocco || undefined} onChange={onChangeDateBloccoFineWeb} style={webDateInputStyle} />
              ) : (
                <>
                  <TouchableOpacity accessibilityRole="button" style={styles.datePickerButton} onPress={() => setShowDatePickerBloccoFine(true)}>
                    <Text style={styles.datePickerButtonText}>📅 {dataFineBlocco || '—'}</Text>
                  </TouchableOpacity>
                  {showDatePickerBloccoFine && (
                    <DateTimePicker value={dataFineBloccoObj} mode="date" display={Platform.OS === 'ios' ? 'inline' : 'default'} minimumDate={dataInizioBloccoObj} onChange={onChangeDateBloccoFine} />
                  )}
                </>
              )}
              <Text style={styles.label}>{t('motivo', lang)}</Text>
              <TextInput accessibilityLabel={t('motivoBloccoPlaceholder', lang)} style={styles.input} placeholder={t('motivoBloccoPlaceholder', lang)} placeholderTextColor={colors.placeholder} value={motivoBlocco} onChangeText={setMotivoBlocco} />
            </ScrollView>
            <View style={styles.modalFooterFixed}>
              <TouchableOpacity accessibilityRole="button" style={[styles.primaryButton, { backgroundColor: colors.danger }]} onPress={confermaBloccoAula}>
                <Text style={[styles.buttonText, { color: colors.testoSuStato }]}>{t('confermaBlocco', lang)}</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* Modale Aggiungi Utente (con ruolo personalizzato e profilo temporaneo) */}
      <Modal visible={modalAggiungiUtente} animationType="slide" transparent onRequestClose={() => setModalAggiungiUtente(false)}>
        <View style={styles.modalOverlay}>
          <View style={styles.modalContentFixed}>
            <View style={styles.modalHeaderFixed}>
              <Text style={styles.modalTitle}>{t('aggiungiUtente', lang)}</Text>
              <TouchableOpacity accessibilityRole="button" accessibilityLabel={lang === 'ar' ? 'إغلاق' : 'Chiudi'} onPress={() => setModalAggiungiUtente(false)}><Text style={styles.closeText}>✕</Text></TouchableOpacity>
            </View>
            <ScrollView style={styles.modalBodyScrollable} keyboardShouldPersistTaps="handled">
              <Text style={styles.label}>{t('nome', lang)}:</Text>
              <TextInput accessibilityLabel={t('nome', lang)} style={styles.input} placeholder={t('nome', lang)} placeholderTextColor={colors.placeholder} value={nuovoUtenteNome} onChangeText={setNuovoUtenteNome} />
              <Text style={styles.label}>{t('email', lang)}:</Text>
              <TextInput accessibilityLabel={t('email', lang)} style={styles.input} placeholder={t('email', lang)} placeholderTextColor={colors.placeholder} autoCapitalize="none" keyboardType="email-address" value={nuovoUtenteEmail} onChangeText={setNuovoUtenteEmail} />

              <Text style={styles.label}>{t('ruolo', lang)}:</Text>
              {!nuovoRuoloPersonalizzatoAttivo ? (
                <>
                  <TouchableOpacity accessibilityRole="button" style={styles.datePickerButton} onPress={() => setModalScegliRuoloNuovoUtente(true)}>
                    <Text style={styles.datePickerButtonText}>{etichettaRuolo(nuovoUtenteRuolo, lang)}</Text>
                  </TouchableOpacity>
                  <TouchableOpacity accessibilityRole="button" onPress={() => { setNuovoRuoloPersonalizzatoAttivo(true); setNuovoUtenteRuolo(''); }}>
                    <Text style={[styles.infoTextSmall, { color: colors.accento, fontWeight: '700', marginBottom: 12 }]}>
                      {lang === 'ar' ? '+ دور مخصص جديد' : '+ Aggiungi un nuovo ruolo'}
                    </Text>
                  </TouchableOpacity>
                </>
              ) : (
                <>
                  <TextInput accessibilityLabel="es. Animatore, Collaboratore..."
                    style={[styles.input, { marginBottom: 8 }]}
                    placeholder="es. Animatore, Collaboratore..."
                    placeholderTextColor={colors.placeholder}
                    value={nuovoUtenteRuolo}
                    onChangeText={setNuovoUtenteRuolo}
                  />
                  <Text style={[styles.infoTextSmall, { marginBottom: 4 }]}>
                    {lang === 'ar' ? 'أدخل اسم الدور الجديد. سيتم استخدامه كدور افتراضي لهذا المستخدم.' : 'Inserisci il nome del nuovo ruolo: verrà impostato come ruolo predefinito di questo utente.'}
                  </Text>
                  <TouchableOpacity accessibilityRole="button" onPress={() => { setNuovoRuoloPersonalizzatoAttivo(false); setNuovoUtenteRuolo('utente'); }}>
                    <Text style={[styles.infoTextSmall, { color: colors.accento, fontWeight: '700', marginBottom: 12 }]}>
                      {lang === 'ar' ? '← اختر من الأدوار الموجودة' : '← Scegli tra i ruoli esistenti'}
                    </Text>
                  </TouchableOpacity>
                </>
              )}
              <Text style={[styles.infoTextSmall, { marginBottom: 12 }]}>
                {lang === 'ar' ? 'يمكن منح صلاحيات خاصة لاحقًا من الإعدادات المتقدمة' : "Eventuali permessi speciali per questo utente si assegnano in un secondo momento dalle impostazioni avanzate."}
              </Text>

              <Text style={styles.label}>{t('password', lang)}:</Text>
              <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center', marginBottom: 4 }}>
                <TextInput accessibilityLabel={t('password', lang)} style={[styles.input, { flex: 1 }]} placeholder={t('password', lang)} placeholderTextColor={colors.placeholder} autoCapitalize="none" value={nuovoUtentePassword} onChangeText={setNuovoUtentePassword} />
                <TouchableOpacity accessibilityRole="button" style={styles.smallEditBtn} onPress={generaPasswordCasuale}>
                  <Text style={[styles.btnText, { color: isDarkMode ? '#F8FAFC' : '#0F172A' }]}>{t('generaPassword', lang)}</Text>
                </TouchableOpacity>
              </View>

              {/* Profilo temporaneo */}
              <View style={{ flexDirection: 'row', alignItems: 'center', marginVertical: 8 }}>
                <TouchableOpacity accessibilityRole="button" onPress={() => setIsTemporaneo(!isTemporaneo)} style={{ marginRight: 8 }}>
                  <View style={[styles.checkboxBox, isTemporaneo && styles.checkboxBoxChecked]}>
                    {isTemporaneo && <Text style={styles.checkboxCheckmark}>✓</Text>}
                  </View>
                </TouchableOpacity>
                <Text style={styles.checkboxLabel}>{t('profiloTemporaneo', lang)}</Text>
              </View>
              {isTemporaneo && (
                <>
                  <Text style={styles.label}>{t('dataScadenza', lang)}</Text>
                  {Platform.OS === 'web' ? (
                    <input
                      type="date"
                      value={dataScadenzaUtente}
                      onChange={(e) => setDataScadenzaUtente(e.target.value)}
                      style={webDateInputStyle}
                    />
                  ) : (
                    <>
                      <TouchableOpacity accessibilityRole="button" style={styles.datePickerButton} onPress={() => setShowDatePickerScadenza(true)}>
                        <Text style={styles.datePickerButtonText}>{dataScadenzaUtente || 'Seleziona data'}</Text>
                      </TouchableOpacity>
                      {showDatePickerScadenza && (
                        <DateTimePicker
                          value={dataScadenzaUtente ? new Date(dataScadenzaUtente + 'T00:00:00') : new Date()}
                          mode="date"
                          display={Platform.OS === 'ios' ? 'inline' : 'default'}
                          minimumDate={new Date()}
                          onChange={(event, selectedDate) => {
                            setShowDatePickerScadenza(Platform.OS === 'ios');
                            if (selectedDate) {
                              setDataScadenzaUtente(dataLocale(selectedDate));
                            }
                          }}
                        />
                      )}
                    </>
                  )}
                </>
              )}

              <Text style={[styles.infoTextSmall, { marginBottom: 12 }]}>{t('notaUtenteManualeBypass', lang)}</Text>
            </ScrollView>
            <View style={styles.modalFooterFixed}>
              <TouchableOpacity accessibilityRole="button" style={styles.primaryButton} onPress={aggiungiUtenteManuale}>
                <Text style={styles.buttonText}>{t('inviaInvito', lang)}</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* Modale Dettaglio Utente */}
      <Modal visible={!!utenteDettaglioTarget} animationType="slide" transparent onRequestClose={() => setUtenteDettaglioTarget(null)}>
        <View style={styles.modalOverlay}>
          <View style={styles.modalContentFixed}>
            {utenteDettaglioTarget && (
              <>
                <View style={styles.modalHeaderFixed}>
                  <Text style={styles.modalTitle} numberOfLines={1}>{utenteDettaglioTarget.nome}</Text>
                  <TouchableOpacity accessibilityRole="button" accessibilityLabel={lang === 'ar' ? 'إغلاق' : 'Chiudi'} onPress={() => setUtenteDettaglioTarget(null)}><Text style={styles.closeText}>✕</Text></TouchableOpacity>
                </View>
                <ScrollView style={styles.modalBodyScrollable}>
                  <Text style={styles.gestioneListMeta}>{t('email', lang)}: {utenteDettaglioTarget.email}</Text>
                  <Text style={[styles.gestioneListMeta, { marginTop: 4 }]}>{t('colonnaRuolo', lang)}: {etichettaRuolo(utenteDettaglioTarget.role, lang)}{utenteDettaglioTarget.rolePersonalizzato ? ` (${utenteDettaglioTarget.rolePersonalizzato})` : ''}</Text>
                  <View style={{ flexDirection: 'row', marginTop: 10, marginBottom: 4 }}>
                    <View style={[styles.statoBadge, { backgroundColor: utenteDettaglioTarget.primoAccessoEffettuato === false ? colors.warning : colors.success }]}>
                      <Text style={styles.statoBadgeText}>
                        {utenteDettaglioTarget.primoAccessoEffettuato === false ? t('invitoInAttesa', lang) : t('emailVerificata', lang)}
                      </Text>
                    </View>
                  </View>
                  <View style={[styles.utentiAzioneRow, { marginTop: 16 }]}>
                    {utenteDettaglioTarget.primoAccessoEffettuato === false && (
                      <TouchableOpacity accessibilityRole="button" style={styles.utentiAzioneBtn} onPress={() => rinviaInvitoUtente(utenteDettaglioTarget.email)}>
                        <Text style={[styles.utentiAzioneBtnText, { color: isDarkMode ? '#F8FAFC' : '#0F172A' }]}>{t('rinviaInvito', lang)}</Text>
                      </TouchableOpacity>
                    )}
                    <TouchableOpacity accessibilityRole="button" style={styles.utentiAzioneBtn} onPress={() => { setUtenteRuoloModalTarget({ id: utenteDettaglioTarget.id, role: utenteDettaglioTarget.role }); setUtenteDettaglioTarget(null); }}>
                      <Text style={[styles.utentiAzioneBtnText, { color: isDarkMode ? '#F8FAFC' : '#0F172A' }]}>{t('cambiaRuolo', lang)}</Text>
                    </TouchableOpacity>
                    {utenteDettaglioTarget.email !== user.email && (
                      <TouchableOpacity accessibilityRole="button" accessibilityLabel={lang === 'ar' ? 'إغلاق' : 'Chiudi'} style={styles.utentiAzioneDeleteBtn} onPress={() => { eliminaUtenteDallaLista(utenteDettaglioTarget); setUtenteDettaglioTarget(null); }}>
                        <Text style={styles.utentiAzioneDeleteBtnText}>✕</Text>
                      </TouchableOpacity>
                    )}
                  </View>
                </ScrollView>
              </>
            )}
          </View>
        </View>
      </Modal>

      {/* Modale Cambia Ruolo (dropdown) */}
      <Modal visible={utenteRuoloModalTarget !== null} animationType="fade" transparent onRequestClose={() => setUtenteRuoloModalTarget(null)}>
        <TouchableOpacity style={styles.modalOverlay} activeOpacity={1} onPress={() => setUtenteRuoloModalTarget(null)}>
          <View style={[styles.dropdownOptionsList, { maxHeight: '75%' }]}>
            <Text style={[styles.label, { textAlign: 'center', marginBottom: 8 }]}>{t('scegliRuolo', lang)}</Text>
            <ScrollView>
              {RUOLI_TUTTI.filter((r) => r !== 'gestore' || userRole === 'gestore').map((ruolo) => {
                const attivo = utenteRuoloModalTarget?.role === ruolo;
                return (
                  <TouchableOpacity accessibilityRole="button" key={ruolo} style={[styles.dropdownOption, attivo && styles.dropdownOptionActive]} onPress={() => utenteRuoloModalTarget && impostaRuoloUtente(utenteRuoloModalTarget.id, ruolo)}>
                    <Text style={[styles.dropdownOptionText, attivo && styles.dropdownOptionTextActive]}>{etichettaRuolo(ruolo, lang)}</Text>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
          </View>
        </TouchableOpacity>
      </Modal>

      {/* Modale Scegli Ruolo per il nuovo utente (sezione Aggiungi Utente) */}
      <Modal visible={modalScegliRuoloNuovoUtente} animationType="fade" transparent onRequestClose={() => setModalScegliRuoloNuovoUtente(false)}>
        <TouchableOpacity style={styles.modalOverlay} activeOpacity={1} onPress={() => setModalScegliRuoloNuovoUtente(false)}>
          <View style={[styles.dropdownOptionsList, { maxHeight: '75%' }]}>
            <Text style={[styles.label, { textAlign: 'center', marginBottom: 8 }]}>{t('scegliRuolo', lang)}</Text>
            <ScrollView>
              {RUOLI_TUTTI.filter((r) => r !== 'gestore' || userRole === 'gestore').map((ruolo) => {
                const attivo = nuovoUtenteRuolo === ruolo;
                return (
                  <TouchableOpacity accessibilityRole="button" key={ruolo} style={[styles.dropdownOption, attivo && styles.dropdownOptionActive]} onPress={() => { setNuovoUtenteRuolo(ruolo); setModalScegliRuoloNuovoUtente(false); }}>
                    <Text style={[styles.dropdownOptionText, attivo && styles.dropdownOptionTextActive]}>{etichettaRuolo(ruolo, lang)}</Text>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
          </View>
        </TouchableOpacity>
      </Modal>

      {/* Modale Profilo Personale (clic su nome in header) */}
      <Modal visible={modalProfiloPersonale} animationType="slide" transparent onRequestClose={() => setModalProfiloPersonale(false)}>
        <View style={styles.modalOverlay}>
          <View style={styles.modalContentFixed}>
            <View style={styles.modalHeaderFixed}>
              <Text style={styles.modalTitle}>{t('profiloPersonale', lang)}</Text>
              <TouchableOpacity accessibilityRole="button" accessibilityLabel={lang === 'ar' ? 'إغلاق' : 'Chiudi'} onPress={() => setModalProfiloPersonale(false)}><Text style={styles.closeText}>✕</Text></TouchableOpacity>
            </View>
            <ScrollView style={styles.modalBodyScrollable}>
              {currentUserData && (
                <>
                  <Text style={styles.gestioneListMeta}><Text style={{ fontWeight: 'bold' }}>{t('nome', lang)}:</Text> {currentUserData.nome}</Text>
                  <Text style={styles.gestioneListMeta}><Text style={{ fontWeight: 'bold' }}>{t('email', lang)}:</Text> {currentUserData.email}</Text>
                  <Text style={styles.gestioneListMeta}><Text style={{ fontWeight: 'bold' }}>{t('ruolo', lang)}:</Text> {etichettaRuolo(currentUserData.role, lang)}{currentUserData.rolePersonalizzato ? ` (${currentUserData.rolePersonalizzato})` : ''}</Text>
                  {currentUserData.role === 'studente' && (
                    <>
                      <Text style={styles.gestioneListMeta}><Text style={{ fontWeight: 'bold' }}>{t('annoScolastico', lang)}:</Text> {currentUserData.annoScolastico || '—'}</Text>
                      <Text style={styles.gestioneListMeta}><Text style={{ fontWeight: 'bold' }}>{t('classe', lang)}:</Text> {currentUserData.classe || '—'}</Text>
                    </>
                  )}
                  <Text style={styles.gestioneListMeta}><Text style={{ fontWeight: 'bold' }}>{t('dataNascita', lang)}:</Text> {currentUserData.dataNascita || '—'}</Text>
                  <Text style={styles.gestioneListMeta}><Text style={{ fontWeight: 'bold' }}>{t('eta', lang)}:</Text> {currentUserData.dataNascita ? calcolaEta(currentUserData.dataNascita) : '—'}</Text>
                  <Text style={styles.gestioneListMeta}><Text style={{ fontWeight: 'bold' }}>{t('dataRegistrazione', lang)}:</Text> {currentUserData.createdAt ? formattaDataOra(currentUserData.createdAt, lang) : '—'}</Text>
                  {currentUserData.dataScadenza && (
                    <Text style={[styles.gestioneListMeta, { color: colors.danger }]}><Text style={{ fontWeight: 'bold' }}>{t('dataScadenza', lang)}:</Text> {formattaDataOra(currentUserData.dataScadenza, lang)}</Text>
                  )}
                </>
              )}
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* Modale Modifica Profilo (da sezione Profili) */}
      <Modal visible={!!utenteProfiloModifica} animationType="slide" transparent onRequestClose={() => { setUtenteProfiloModifica(null); setProfiloModificaDati({}); }}>
        <KeyboardAvoidingView
          style={styles.modalOverlay}
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          keyboardVerticalOffset={Platform.OS === 'ios' ? 0 : 24}
        >
          <View style={styles.modalContentFixed}>
            <View style={styles.modalHeaderFixed}>
              <Text style={styles.modalTitle}>{canModificareProfili ? t('modificaProfilo', lang) : t('profiloPersonale', lang)}</Text>
              <TouchableOpacity accessibilityRole="button" accessibilityLabel={lang === 'ar' ? 'إغلاق' : 'Chiudi'} onPress={() => { setUtenteProfiloModifica(null); setProfiloModificaDati({}); }}><Text style={styles.closeText}>✕</Text></TouchableOpacity>
            </View>
            <ScrollView style={styles.modalBodyScrollable} keyboardShouldPersistTaps="handled">
              {utenteProfiloModifica && (
                <>
                  <Text style={styles.label}>{t('nome', lang)}</Text>
                  <TextInput
                    style={[styles.input, !canModificareProfili && { backgroundColor: colors.surfaceAlt }]}
                    value={profiloModificaDati.nome || ''}
                    onChangeText={(text) => canModificareProfili && setProfiloModificaDati(prev => ({ ...prev, nome: text }))}
                    editable={canModificareProfili}
                    placeholderTextColor={colors.placeholder}
                  />
                  <Text style={styles.label}>{t('email', lang)}</Text>
                  <TextInput
                    style={[styles.input, { backgroundColor: colors.surfaceAlt }]}
                    value={utenteProfiloModifica.email || ''}
                    editable={false}
                    placeholderTextColor={colors.placeholder}
                  />

                  <Text style={styles.label}>{t('ruolo', lang)}</Text>
                  {canModificareProfili ? (
                    <TouchableOpacity accessibilityRole="button"
                      style={styles.dropdownTrigger}
                      onPress={() => setModalScegliRuoloProfilo(true)}
                    >
                      <Text style={styles.dropdownTriggerText}>
                        {etichettaRuolo(utenteProfiloModifica.role, lang)}{utenteProfiloModifica.rolePersonalizzato ? ` (${utenteProfiloModifica.rolePersonalizzato})` : ''}
                      </Text>
                      <Text style={styles.dropdownArrow}>▼</Text>
                    </TouchableOpacity>
                  ) : (
                    <View style={[styles.input, { backgroundColor: colors.surfaceAlt, justifyContent: 'center' }]}>
                      <Text style={{ color: colors.textMain }}>
                        {etichettaRuolo(utenteProfiloModifica.role, lang)}{utenteProfiloModifica.rolePersonalizzato ? ` (${utenteProfiloModifica.rolePersonalizzato})` : ''}
                      </Text>
                    </View>
                  )}

                  {utenteProfiloModifica.role === 'studente' && (
                    <>
                      <Text style={[styles.label, { marginTop: 8 }]}>{t('annoScolastico', lang)}</Text>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 4 }}>
                        <View style={[styles.datePickerButton, { flex: 1, marginBottom: 0 }]}>
                          <Text style={styles.datePickerButtonText}>{profiloModificaDati.annoScolastico || annoScolasticoAttuale()}</Text>
                        </View>
                        {canModificareProfili && (
                          <TouchableOpacity accessibilityRole="button" style={styles.smallEditBtn} onPress={() => setProfiloModificaDati(prev => ({ ...prev, annoScolastico: annoScolasticoAttuale() }))}>
                            <Text style={[styles.btnText, { color: isDarkMode ? '#F8FAFC' : '#0F172A' }]}>{t('generaAnnoScolastico', lang)}</Text>
                          </TouchableOpacity>
                        )}
                      </View>

                      <Text style={[styles.label, { marginTop: 8 }]}>{t('classe', lang)}</Text>
                      <TouchableOpacity accessibilityRole="button"
                        style={styles.datePickerButton}
                        onPress={() => canModificareProfili && setModalScegliClasseProfilo(true)}
                        disabled={!canModificareProfili}
                      >
                        <Text style={styles.datePickerButtonText}>{profiloModificaDati.classe || t('classe', lang)}</Text>
                      </TouchableOpacity>
                    </>
                  )}

                  <Text style={[styles.label, { marginTop: 8 }]}>{t('dataNascita', lang)}</Text>
                  {Platform.OS === 'web' ? (
                    <input
                      type="date"
                      value={profiloModificaDati.dataNascita || ''}
                      onChange={(e) => canModificareProfili && setProfiloModificaDati(prev => ({ ...prev, dataNascita: e.target.value }))}
                      style={webDateInputStyle}
                      disabled={!canModificareProfili}
                    />
                  ) : (
                    <TouchableOpacity accessibilityRole="button"
                      style={[styles.datePickerButton, !canModificareProfili && { opacity: 0.6 }]}
                      onPress={() => canModificareProfili && setShowDatePickerProfiloNascita(true)}
                      disabled={!canModificareProfili}
                    >
                      <Text style={styles.datePickerButtonText}>{profiloModificaDati.dataNascita || 'Seleziona'}</Text>
                    </TouchableOpacity>
                  )}
                  {showDatePickerProfiloNascita && (
                    <DateTimePicker
                      value={profiloModificaDati.dataNascita ? new Date(profiloModificaDati.dataNascita + 'T00:00:00') : new Date()}
                      mode="date"
                      display={Platform.OS === 'ios' ? 'inline' : 'default'}
                      maximumDate={new Date()}
                      onChange={(event, selectedDate) => {
                        setShowDatePickerProfiloNascita(Platform.OS === 'ios');
                        if (selectedDate) {
                          setProfiloModificaDati(prev => ({ ...prev, dataNascita: dataLocale(selectedDate) }));
                        }
                      }}
                    />
                  )}
                  {profiloModificaDati.dataNascita && (
                    <Text style={styles.infoTextSmall}>{t('eta', lang)}: {calcolaEta(profiloModificaDati.dataNascita)}</Text>
                  )}

                  <Text style={[styles.label, { marginTop: 8 }]}>{t('dataScadenza', lang)} (opzionale)</Text>
                  {Platform.OS === 'web' ? (
                    <input
                      type="date"
                      value={profiloModificaDati.dataScadenza || ''}
                      onChange={(e) => canModificareProfili && setProfiloModificaDati(prev => ({ ...prev, dataScadenza: e.target.value }))}
                      style={webDateInputStyle}
                      disabled={!canModificareProfili}
                    />
                  ) : (
                    <TouchableOpacity accessibilityRole="button"
                      style={[styles.datePickerButton, !canModificareProfili && { opacity: 0.6 }]}
                      onPress={() => canModificareProfili && setShowDatePickerProfiloScadenza(true)}
                      disabled={!canModificareProfili}
                    >
                      <Text style={styles.datePickerButtonText}>{profiloModificaDati.dataScadenza || 'Nessuna'}</Text>
                    </TouchableOpacity>
                  )}
                  {showDatePickerProfiloScadenza && (
                    <DateTimePicker
                      value={profiloModificaDati.dataScadenza ? new Date(profiloModificaDati.dataScadenza + 'T00:00:00') : new Date()}
                      mode="date"
                      display={Platform.OS === 'ios' ? 'inline' : 'default'}
                      onChange={(event, selectedDate) => {
                        setShowDatePickerProfiloScadenza(Platform.OS === 'ios');
                        if (selectedDate) {
                          setProfiloModificaDati(prev => ({ ...prev, dataScadenza: dataLocale(selectedDate) }));
                        }
                      }}
                    />
                  )}

                  {canModificareProfili && (
                    <TouchableOpacity accessibilityRole="button" style={[styles.primaryButton, { marginTop: 16 }]} onPress={salvaModificaProfilo}>
                      <Text style={styles.buttonText}>{t('salvaModifiche', lang)}</Text>
                    </TouchableOpacity>
                  )}
                </>
              )}
            </ScrollView>

            {/* Dropdown "Scegli Classe" disegnato SOPRA il contenuto di questa
                stessa modale (non è una Modal separata) così è sempre visibile
                e selezionabile, invece di finire dietro la finestra Modifica Profilo. */}
            {modalScegliClasseProfilo && (
              <TouchableOpacity
                style={styles.dropdownOverlayInModal}
                activeOpacity={1}
                onPress={() => setModalScegliClasseProfilo(false)}
              >
                <View style={[styles.dropdownOptionsList, { maxHeight: '75%' }]}>
                  <Text style={[styles.label, { textAlign: 'center', marginBottom: 8 }]}>{t('classe', lang)}</Text>
                  <ScrollView>
                    {(classiLista.length > 0 ? classiLista.map(c => c.nome) : CLASSI_DISPONIBILI).map((cls) => {
                      const attivo = profiloModificaDati.classe === cls;
                      return (
                        <TouchableOpacity accessibilityRole="button" key={cls} style={[styles.dropdownOption, attivo && styles.dropdownOptionActive]} onPress={() => { setProfiloModificaDati(prev => ({ ...prev, classe: cls })); setModalScegliClasseProfilo(false); }}>
                          <Text style={[styles.dropdownOptionText, attivo && styles.dropdownOptionTextActive]}>{nomeClasseVisibile(cls)}</Text>
                        </TouchableOpacity>
                      );
                    })}
                  </ScrollView>
                </View>
              </TouchableOpacity>
            )}

            {/* Dropdown "Scegli Ruolo", stesso principio: disegnato dentro questa
                modale invece che come Modal separata, così non finisce mai dietro. */}
            {modalScegliRuoloProfilo && utenteProfiloModifica && (
              <TouchableOpacity
                style={styles.dropdownOverlayInModal}
                activeOpacity={1}
                onPress={() => setModalScegliRuoloProfilo(false)}
              >
                <View style={[styles.dropdownOptionsList, { maxHeight: '75%' }]}>
                  <Text style={[styles.label, { textAlign: 'center', marginBottom: 8 }]}>{t('scegliRuolo', lang)}</Text>
                  <ScrollView>
                    {RUOLI_TUTTI.filter((r) => r !== 'gestore' || userRole === 'gestore').map((ruolo) => {
                      const attivo = utenteProfiloModifica.role === ruolo;
                      return (
                        <TouchableOpacity accessibilityRole="button"
                          key={ruolo}
                          style={[styles.dropdownOption, attivo && styles.dropdownOptionActive]}
                          onPress={() => { impostaRuoloUtente(utenteProfiloModifica.id, ruolo); setModalScegliRuoloProfilo(false); }}
                        >
                          <Text style={[styles.dropdownOptionText, attivo && styles.dropdownOptionTextActive]}>{etichettaRuolo(ruolo, lang)}</Text>
                        </TouchableOpacity>
                      );
                    })}
                  </ScrollView>
                </View>
              </TouchableOpacity>
            )}
          </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* Modale Impostazioni Avanzate – Permessi (tabella semplice) */}
      <Modal visible={utentePermessiTarget !== null} animationType="slide" transparent onRequestClose={() => setUtentePermessiTarget(null)}>
        <View style={styles.modalOverlay}>
          <View style={[styles.modalContentFixed, styles.modalContentWide, { maxHeight: '90%' }]}>
            {utentePermessiTarget && (
              <>
                <View style={styles.modalHeaderFixed}>
                  <Text style={styles.modalTitle} numberOfLines={1}>{lang === 'ar' ? `الصلاحيات لـ ${utentePermessiTarget.nome}` : `Permessi per ${utentePermessiTarget.nome}`}</Text>
                  <TouchableOpacity accessibilityRole="button" accessibilityLabel={lang === 'ar' ? 'إغلاق' : 'Chiudi'} onPress={() => setUtentePermessiTarget(null)}><Text style={styles.closeText}>✕</Text></TouchableOpacity>
                </View>
                <ScrollView style={styles.modalBodyScrollable} keyboardShouldPersistTaps="handled">
                  <Text style={[styles.label, { marginBottom: 8 }]}>{lang === 'ar' ? 'الدور الأساسي: ' : 'Ruolo base: '}<Text style={{ fontWeight: '700' }}>{etichettaRuolo(utentePermessiTarget.role, lang)}</Text></Text>

                  <View style={styles.legendaRow}>
                    <View style={styles.legendaItem}>
                      <View style={[styles.legendaDot, { backgroundColor: colors.textMuted }]} />
                      <Text style={styles.infoTextSmall}>{lang === 'ar' ? 'حسب الدور الأساسي' : 'Standard (dal ruolo)'}</Text>
                    </View>
                    <View style={styles.legendaItem}>
                      <View style={[styles.legendaDot, { backgroundColor: colors.primary }]} />
                      <Text style={styles.infoTextSmall}>{lang === 'ar' ? 'مخصّص' : 'Personalizzato'}</Text>
                    </View>
                  </View>

                  <View style={styles.permTable}>
                    <View style={styles.permTableHeaderRow}>
                      <Text style={[styles.permTableHeaderCell, { flex: 3 }]}>{t('permessoLabel', lang)}</Text>
                      <Text style={[styles.permTableHeaderCell, styles.permTableHeaderCellCenter, { flex: 1 }]}>{t('attivoLabel', lang)}</Text>
                    </View>
                    {(() => {
                      let categoriaCorrente: any = null;
                      let rigaIdx = 0;
                      return RIGHE_TABELLA_PERMESSI.map((riga) => {
                        const value = permessiModifica[riga.permessoKey];
                        const defaultValue = riga.defaultFn(utentePermessiTarget.role);
                        const isOverride = value !== defaultValue;
                        const nuovaCategoria = riga.categoriaKey !== categoriaCorrente;
                        categoriaCorrente = riga.categoriaKey;
                        const isAlt = rigaIdx % 2 === 1;
                        rigaIdx += 1;
                        return (
                          <View key={riga.permessoKey}>
                            {nuovaCategoria && (
                              <View style={styles.permTableCategoriaRow}>
                                <Text style={styles.permTableCategoriaText}>{t(riga.categoriaKey, lang)}</Text>
                              </View>
                            )}
                            <TouchableOpacity accessibilityRole="button"
                              style={[styles.permTableRow, isAlt && styles.tableRowAlt]}
                              onPress={() => togglePermesso(riga.permessoKey)}
                            >
                              <View style={{ flexShrink: 1, flexDirection: isRTL ? 'row-reverse' : 'row', alignItems: 'center', flexWrap: 'wrap', gap: 8, paddingLeft: isRTL ? 8 : 0, paddingRight: isRTL ? 0 : 8 }}>
                                <Text style={styles.permTableCellLabel}>{lang === 'ar' ? riga.labelAr : riga.label}</Text>
                                {isOverride && (
                                  <View style={styles.permessoBadgeOverride}>
                                    <Text style={styles.permessoBadgeOverrideText}>{lang === 'ar' ? 'مخصّص' : 'Personalizzato'}</Text>
                                  </View>
                                )}
                                <View style={[styles.permTableCellToggle, { flex: 0 }]}>
                                  <View style={[styles.checkboxBox, value && styles.checkboxBoxChecked]}>
                                    {value && <Text style={styles.checkboxCheckmark}>✓</Text>}
                                  </View>
                                </View>
                              </View>
                            </TouchableOpacity>
                          </View>
                        );
                      });
                    })()}
                    {sezioniLista.length > 0 && (
                      <View>
                        <View style={styles.permTableCategoriaRow}>
                          <Text style={styles.permTableCategoriaText}>{lang === 'ar' ? 'عناصر الصفحة الرئيسية' : 'Voci della Home'}</Text>
                        </View>
                        {sezioniLista.map((sez, i) => {
                          const chiave = chiaveVisibilitaSezione(sez);
                          const value = permessiModifica[chiave] === true;
                          const defaultValue = visibilitaSezioneDefaultRuolo(utentePermessiTarget.role, sez);
                          const isOverride = value !== defaultValue;
                          return (
                            <TouchableOpacity accessibilityRole="button" key={chiave} style={[styles.permTableRow, i % 2 === 1 && styles.tableRowAlt]} onPress={() => togglePermesso(chiave)}>
                              <View style={{ flexShrink: 1, flexDirection: isRTL ? 'row-reverse' : 'row', alignItems: 'center', flexWrap: 'wrap', gap: 8, paddingLeft: isRTL ? 8 : 0, paddingRight: isRTL ? 0 : 8 }}>
                                <Text style={styles.permTableCellLabel}>
                                  {(lang === 'ar' ? 'يرى: ' : 'Vede: ') + risolviNomeSezione(sez.nome, lang)}
                                </Text>
                                {isOverride && (
                                  <View style={styles.permessoBadgeOverride}>
                                    <Text style={styles.permessoBadgeOverrideText}>{lang === 'ar' ? 'مخصّص' : 'Personalizzato'}</Text>
                                  </View>
                                )}
                                <View style={[styles.permTableCellToggle, { flex: 0 }]}>
                                  <View style={[styles.checkboxBox, value && styles.checkboxBoxChecked]}>
                                    {value && <Text style={styles.checkboxCheckmark}>✓</Text>}
                                  </View>
                                </View>
                              </View>
                            </TouchableOpacity>
                          );
                        })}
                      </View>
                    )}
                  </View>
                </ScrollView>
                <View style={styles.modalFooterFixed}>
                  <View style={{ flexDirection: 'row', gap: 8 }}>
                    <TouchableOpacity accessibilityRole="button" style={[styles.primaryButton, { backgroundColor: colors.danger, flex: 1 }]} onPress={() => { setPermessiModifica({}); setUtentePermessiTarget(null); }}>
                      <Text style={[styles.buttonText, { color: colors.testoSuStato }]}>{t('resetLabel', lang)}</Text>
                    </TouchableOpacity>
                    <TouchableOpacity accessibilityRole="button" style={[styles.primaryButton, { flex: 2 }]} onPress={salvaPermessiUtente}>
                      <Text style={styles.buttonText}>{t('salva', lang)}</Text>
                    </TouchableOpacity>
                  </View>
                </View>
              </>
            )}
          </View>
        </View>
      </Modal>

    </SafeAreaView>
  );
}
