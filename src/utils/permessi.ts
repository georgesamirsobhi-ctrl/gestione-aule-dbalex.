// Permessi di base di ogni ruolo. Le liste devono restare allineate a firestore.rules
// (lo controlla tests/permessi.test.ts).
import {
  puoGestireAulaStudio,
  RUOLO_ASSISTENTE_AULA_STUDIO_IPI,
  RUOLO_ASSISTENTE_AULA_STUDIO_MEDIE,
} from '@/components/aula-studio/aula-studio-constants';

export const RUOLI_TIPO_SEGRETERIA = ['segreteria', 'segreteriaSBase', 'presideIpi', 'vicePresideIpi', 'presideAbm', 'oratorio'];
// 'studente' e 'insegnante' sono ora ruoli veri e propri, selezionabili come tutti gli altri.
// Solo questi ruoli passano dalla schermata "Completa profilo" (scelta Studente/Insegnante),
// che sovrascrive il ruolo: un ruolo assegnato dal gestore (es. Economo, Assistente
// Aula Studio) non deve mai essere rimpiazzato da quella scelta.
export const RUOLI_CON_SCELTA_TIPO = ['utente', 'studente', 'insegnante'];
export const deveCompletareProfilo = (dati) =>
  !dati.profiloCompleto && RUOLI_CON_SCELTA_TIPO.includes(dati.role || 'utente') && !dati.rolePersonalizzato;
export const RUOLI_TUTTI = ['utente', 'TEVT', 'segreteriaTevt', 'studente', 'insegnante', 'gestore', 'economo', ...RUOLI_TIPO_SEGRETERIA, 'manutentore', RUOLO_ASSISTENTE_AULA_STUDIO_IPI, RUOLO_ASSISTENTE_AULA_STUDIO_MEDIE];

// Funzioni di permesso esistenti
// Direttore (gestore) ed Economo hanno accesso totale. Restano solo del Direttore: reset dati,
// assegnazione permessi ai ruoli personalizzati e caricamento dei manuali.
export const puoGestireUtenti = (ruolo) => ruolo === 'gestore' || ruolo === 'economo' || RUOLI_TIPO_SEGRETERIA.includes(ruolo);
export const puoGestireDominiEmail = (ruolo) => ruolo === 'gestore' || ruolo === 'economo' || RUOLI_TIPO_SEGRETERIA.includes(ruolo);
// "Ha accesso alla sezione Gestione prenotazioni". CHI può approvare QUALE prenotazione lo decide
// src/utils/regole-approvazione.ts (reparto, classe, orario). TEVT e Segreteria TEVT approvano solo il loro.
export const puoApprovarePrenotazioni = (ruolo) =>
  ruolo === 'gestore' || ruolo === 'economo' || ruolo === 'TEVT' || ruolo === 'segreteriaTevt' || RUOLI_TIPO_SEGRETERIA.includes(ruolo);
export const puoGestireAule = (ruolo) => ruolo === 'gestore' || RUOLI_TIPO_SEGRETERIA.includes(ruolo) || ruolo === 'economo';
export const puoPrenotareAule = (ruolo) => !!ruolo;
export const puoSegnalareGuasto = (ruolo) => !!ruolo;
export const puoGestireManutenzione = (ruolo) => ruolo === 'gestore' || ruolo === 'economo' || ruolo === 'manutentore';
export const puoEsportareUtentiPrenotazioni = (ruolo) => ruolo === 'gestore' || ruolo === 'economo' || RUOLI_TIPO_SEGRETERIA.includes(ruolo);
export const puoEsportarePrenotazioniSegnalazioni = (ruolo) => ruolo === 'gestore' || ruolo === 'economo';
export const puoResettareDati = (ruolo) => ruolo === 'gestore';
export const puoVedereRegistroAttivita = (ruolo) => ruolo === 'gestore' || ruolo === 'economo';

// NUOVE FUNZIONI PER PROFILI E CLASSI
export const puoVedereProfili = (ruolo) => 
  ruolo === 'gestore' || 
  ruolo === 'economo' ||
  RUOLI_TIPO_SEGRETERIA.includes(ruolo) ||
  ruolo === 'presideAbm' ||
  ruolo === 'oratorio';

export const puoModificareProfili = (ruolo) =>
  ruolo === 'gestore' ||
  ruolo === 'economo' ||
  ruolo === 'segreteria' ||
  ruolo === 'segreteriaSBase' ||
  ruolo === 'presideIpi' ||
  ruolo === 'vicePresideIpi';

export const puoGestireClassi = (ruolo) =>
  ruolo === 'gestore' || ruolo === 'economo' || ruolo === 'segreteria' || ruolo === 'segreteriaSBase';

// Conferma (o rifiuta) chi, nella schermata "Completa profilo", dichiara di essere insegnante:
// finché non è confermato resta "utente". Di default Direttore e Segreterie; assegnabile ad
// altri dalla tabella permessi (Impostazioni Avanzate).
export const puoConfermareInsegnanti = (ruolo) =>
  ruolo === 'gestore' || ruolo === 'segreteria' || ruolo === 'segreteriaSBase';

export const puoCreareRuoliPersonalizzati = (ruolo) =>
  ruolo === 'gestore' || ruolo === 'economo' || RUOLI_TIPO_SEGRETERIA.includes(ruolo);

export const puoAssegnarePermessiRuoliPersonalizzati = (ruolo) =>
  ruolo === 'gestore';

// Carica/sostituisce i due manuali amministrativi (IT/AR) mostrati come
// download nella schermata di accesso — riservato al gestore, come il reset dati.
export const puoGestireManuali = (ruolo) => ruolo === 'gestore';

// Vede i due manuali amministrativi (IT/AR) come scelte di download nel
// pulsante "Manuali": gestore + staff di segreteria/direzione, che sono già
// gli stessi ruoli che gestiscono utenti e prenotazioni. Tutti gli altri
// ruoli (studenti, insegnanti, TEVT, utente generico) vedono nello stesso
// pulsante solo la guida interattiva, non i manuali amministrativi.
export const puoVedereManualiAmministrativi = (ruolo) => ruolo === 'gestore' || ruolo === 'economo' || RUOLI_TIPO_SEGRETERIA.includes(ruolo);

// Quali altri utenti può leggere una persona. Stesse condizioni di `leggeUtenti` in firestore.rules.
// 'insegnanti': solo loro, per assegnare i turni di Aula Studio.
export const PERMESSI_ELENCO_UTENTI: Record<string, (ruolo: any) => boolean> = {
  puoGestireUtenti, puoGestireBlocchi: puoGestireUtenti, puoVedereProfili, puoModificareProfili,
  puoEsportareUtentiPrenotazioni, puoConfermareInsegnanti, puoAssegnarePermessiRuoliPersonalizzati,
};
type Permessi = Record<string, (ruolo: any) => boolean>;
const haUno = (utente: any, permessi: Permessi) =>
  Object.entries(permessi).some(([chiave, perRuolo]) => {
    const scelta = utente?.permessiSovrascritti?.[chiave];
    return scelta === undefined || scelta === null ? perRuolo(utente?.role) : scelta === true;
  });
export const utentiVisibili = (utente: any): 'tutti' | 'insegnanti' | 'nessuno' =>
  haUno(utente, PERMESSI_ELENCO_UTENTI) ? 'tutti' : haUno(utente, { puoGestireAulaStudio }) ? 'insegnanti' : 'nessuno';

// Chi legge nome ed email di chi prenota o segnala un guasto. Gli altri vedono solo le proprie voci e gli
// orari occupati. Stesse condizioni di `leggePrenotazioni` e `leggeSegnalazioni` in firestore.rules.
export const PERMESSI_DATI_PRENOTAZIONI: Permessi = {
  puoApprovarePrenotazioni, puoGestireAule, puoEsportareUtentiPrenotazioni, puoEsportarePrenotazioniSegnalazioni, puoResettareDati,
};
export const PERMESSI_DATI_SEGNALAZIONI: Permessi = { puoGestireManutenzione, puoEsportarePrenotazioniSegnalazioni, puoResettareDati };
export const vedeDatiPrenotazioni = (utente: any) => haUno(utente, PERMESSI_DATI_PRENOTAZIONI);
export const vedeDatiSegnalazioni = (utente: any) => haUno(utente, PERMESSI_DATI_SEGNALAZIONI);

// Configurazione righe della tabella permessi (Impostazioni Avanzate).
// Ogni riga rappresenta un singolo permesso, raggruppato per categoria.
export const RIGHE_TABELLA_PERMESSI = [
  { categoriaKey: 'sezStruttura', permessoKey: 'puoGestireAule', label: 'Gestire sezioni e aule', labelAr: 'إدارة الأقسام والقاعات', defaultFn: puoGestireAule },
  { categoriaKey: 'sezPrenotazioni', permessoKey: 'puoApprovarePrenotazioni', label: 'Approvare/rifiutare prenotazioni', labelAr: 'الموافقة على الحجوزات أو رفضها', defaultFn: puoApprovarePrenotazioni },
  { categoriaKey: 'sezManutenzione', permessoKey: 'puoGestireManutenzione', label: 'Gestire segnalazioni (stati, diario)', labelAr: 'إدارة البلاغات (الحالات، السجل اليومي)', defaultFn: puoGestireManutenzione },
  { categoriaKey: 'sezUtentiDomini', permessoKey: 'puoGestireUtenti', label: 'Gestire utenti (aggiungere, modificare ruoli, eliminare)', labelAr: 'إدارة المستخدمين (إضافة، تعديل الأدوار، حذف)', defaultFn: puoGestireUtenti },
  { categoriaKey: 'sezUtentiDomini', permessoKey: 'puoGestireDominiEmail', label: 'Gestire domini email consentiti', labelAr: 'إدارة نطاقات البريد الإلكتروني المسموح بها', defaultFn: puoGestireDominiEmail },
  { categoriaKey: 'sezUtentiDomini', permessoKey: 'puoConfermareInsegnanti', label: 'Confermare o rifiutare le richieste di chi si registra come insegnante', labelAr: 'تأكيد أو رفض طلبات من يسجّل كمعلم', defaultFn: puoConfermareInsegnanti },
  { categoriaKey: 'sezBlocchi', permessoKey: 'puoGestireBlocchi', label: 'Bloccare/sbloccare utenti', labelAr: 'حظر/إلغاء حظر المستخدمين', defaultFn: puoGestireUtenti },
  { categoriaKey: 'sezReset', permessoKey: 'puoResettareDati', label: 'Eseguire reset dei dati (prenotazioni, manutenzione)', labelAr: 'إعادة تعيين البيانات (الحجوزات، الصيانة)', defaultFn: puoResettareDati },
  { categoriaKey: 'sezEsportazione', permessoKey: 'puoEsportareUtentiPrenotazioni', label: 'Esportare utenti e prenotazioni', labelAr: 'تصدير المستخدمين والحجوزات', defaultFn: puoEsportareUtentiPrenotazioni },
  { categoriaKey: 'sezEsportazione', permessoKey: 'puoEsportarePrenotazioniSegnalazioni', label: 'Esportare prenotazioni e segnalazioni di manutenzione', labelAr: 'تصدير الحجوزات وبلاغات الصيانة', defaultFn: puoEsportarePrenotazioniSegnalazioni },
  { categoriaKey: 'registroAttivita', permessoKey: 'puoVedereRegistroAttivita', label: 'Vedere ed esportare il registro attività', labelAr: 'عرض وتصدير سجل النشاط', defaultFn: puoVedereRegistroAttivita },
  { categoriaKey: 'profili', permessoKey: 'puoVedereProfili', label: 'Visualizzare la sezione Profili', labelAr: 'عرض قسم الملفات الشخصية', defaultFn: puoVedereProfili },
  { categoriaKey: 'profili', permessoKey: 'puoModificareProfili', label: 'Modificare i profili altrui', labelAr: 'تعديل ملفات المستخدمين الآخرين', defaultFn: puoModificareProfili },
  { categoriaKey: 'classi', permessoKey: 'puoGestireClassi', label: 'Gestire le classi (in Impostazioni)', labelAr: 'إدارة الفصول (في الإعدادات)', defaultFn: puoGestireClassi },
  { categoriaKey: 'sezRuoliPersonalizzati', permessoKey: 'puoCreareRuoliPersonalizzati', label: 'Creare ruoli personalizzati (in Aggiungi Utente)', labelAr: 'إنشاء أدوار مخصّصة (في إضافة مستخدم)', defaultFn: puoCreareRuoliPersonalizzati },
  { categoriaKey: 'sezRuoliPersonalizzati', permessoKey: 'puoAssegnarePermessiRuoliPersonalizzati', label: 'Assegnare permessi a ruoli personalizzati', labelAr: 'تعيين صلاحيات للأدوار المخصّصة', defaultFn: puoAssegnarePermessiRuoliPersonalizzati },
  { categoriaKey: 'sezAulaStudio', permessoKey: 'puoGestireAulaStudio', label: 'Gestire Aula Studio (appello, pallini, sanzioni, impostazioni)', labelAr: 'إدارة قاعة الدراسة (الحضور، النقاط، العقوبات، الإعدادات)', defaultFn: puoGestireAulaStudio },
  { categoriaKey: 'sezManuali', permessoKey: 'puoGestireManuali', label: 'Caricare i manuali amministrativi (IT/AR) mostrati nella schermata di accesso', labelAr: 'رفع الأدلة الإدارية (إيطالي/عربي) الظاهرة في شاشة الدخول', defaultFn: puoGestireManuali },
  { categoriaKey: 'sezManuali', permessoKey: 'puoVedereManualiAmministrativi', label: 'Vedere i manuali amministrativi (IT/AR) tra le scelte del pulsante "Manuali"', labelAr: 'رؤية الأدلة الإدارية (إيطالي/عربي) ضمن خيارات زر "الأدلة"', defaultFn: puoVedereManualiAmministrativi }
];
