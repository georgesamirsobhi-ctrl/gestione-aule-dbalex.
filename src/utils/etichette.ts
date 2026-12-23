// Etichette leggibili (mesi, date, ruoli, sezioni, guasti) in italiano e arabo.
import { RUOLO_ASSISTENTE_AULA_STUDIO_IPI, RUOLO_ASSISTENTE_AULA_STUDIO_MEDIE } from '@/components/aula-studio/aula-studio-constants';
import { t } from '@/i18n/testi';
import { numArabo } from '@/utils/numeri-arabo';

export const NOMI_MESI = {
  it: {
    '01': 'Gennaio', '02': 'Febbraio', '03': 'Marzo', '04': 'Aprile',
    '05': 'Maggio', '06': 'Giugno', '07': 'Luglio', '08': 'Agosto',
    '09': 'Settembre', '10': 'Ottobre', '11': 'Novembre', '12': 'Dicembre'
  },
  ar: {
    '01': 'يناير', '02': 'فبراير', '03': 'مارس', '04': 'أبريل',
    '05': 'مايو', '06': 'يونيو', '07': 'يوليو', '08': 'أغسطس',
    '09': 'سبتمبر', '10': 'أكتوبر', '11': 'نوفمبر', '12': 'ديسمبر'
  }
};

export const formattaMeseAnno = (ym, currentLang) => {
  if (!ym) return '';
  const [anno, mese] = ym.split('-');
  const mesi = NOMI_MESI[currentLang] || NOMI_MESI['it'];
  return `${mesi[mese] || mese} ${numArabo(anno, currentLang)}`;
};

export const formattaDataOra = (iso, currentLang) => {
  if (!iso) return '';
  const d = new Date(iso);
  if (isNaN(d.getTime())) return iso;
  const gg = String(d.getDate()).padStart(2, '0');
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const aaaa = d.getFullYear();
  const hh = String(d.getHours()).padStart(2, '0');
  const min = String(d.getMinutes()).padStart(2, '0');
  const testo = `${gg}/${mm}/${aaaa} ${hh}:${min}`;
  return numArabo(testo, currentLang);
};

export const etichettaRuolo = (ruolo, currentLang) => {
  if (ruolo === 'studente') return currentLang === 'ar' ? 'طالب' : 'STUDENTE';
  if (ruolo === 'insegnante') return currentLang === 'ar' ? 'معلم' : 'INSEGNANTE';
  if (ruolo === 'gestore') return currentLang === 'ar' ? 'المدير' : 'DIRETTORE';
  if (ruolo === 'manutentore') return currentLang === 'ar' ? 'الصيانة / تقنية المعلومات' : 'MANUTENTORE / IT';
  if (ruolo === 'economo') return currentLang === 'ar' ? 'أمين الصندوق' : 'ECONOMO';
  if (ruolo === 'segreteria') return currentLang === 'ar' ? 'السكرتارية IPI' : 'SEGRETERIA IPI';
  if (ruolo === 'segreteriaSBase') return currentLang === 'ar' ? 'سكرتارية المدرسة الأساسية' : 'SEGRETERIA S. BASE';
  if (ruolo === 'presideIpi') return currentLang === 'ar' ? 'مدير المعهد IPI' : 'PRESIDE IPI';
  if (ruolo === 'vicePresideIpi') return currentLang === 'ar' ? 'نائب مدير المعهد IPI' : 'VICE PRESIDE IPI';
  if (ruolo === 'presideAbm') return currentLang === 'ar' ? 'مدير المدرسة الأساسية' : 'PRESIDE S. BASE';
  if (ruolo === 'oratorio') return currentLang === 'ar' ? 'الأوراتوريو' : 'ORATORIO';
  if (ruolo === 'TEVT') return currentLang === 'ar' ? 'TEVT' : 'TEVT';
  if (ruolo === 'segreteriaTevt') return currentLang === 'ar' ? 'سكرتارية TEVT' : 'SEGRETERIA TEVT';
  if (ruolo === RUOLO_ASSISTENTE_AULA_STUDIO_IPI) return currentLang === 'ar' ? 'مساعد قاعة الدراسة - المعهد الصناعي' : 'ASSISTENTE AULA STUDIO IPI';
  if (ruolo === RUOLO_ASSISTENTE_AULA_STUDIO_MEDIE) return currentLang === 'ar' ? 'مساعد قاعة الدراسة - الإعدادية' : 'ASSISTENTE AULA STUDIO MEDIE';
  return currentLang === 'ar' ? 'مستخدم' : 'UTENTE';
};

export const SEZIONI_TRADUZIONI_AR = {
  'Scuola Base': 'التعليم الأساسي',
  'Scuola Media': 'المدرسة الاعدادية',
  'Scuola Professionale': 'المعهد الصناعى',
  'TEVT': 'TEVT',
  'Comuni': 'مناطق مشتركة'
};
export const etichettaSezione = (nome, currentLang) => {
  if (!nome) return nome;
  if (currentLang === 'ar' && SEZIONI_TRADUZIONI_AR[nome]) return SEZIONI_TRADUZIONI_AR[nome];
  return nome;
};

export const etichettaTipoGuasto = (tipo, currentLang) =>
  tipo === 'elettrico' ? t('elettrico', currentLang)
  : tipo === 'informatico' ? t('informatico', currentLang)
  : tipo === 'strutturale' ? t('strutturale', currentLang)
  : t('altroTipoGuasto', currentLang);

export const GIORNI_SETTIMANA = {
  it: ['Domenica', 'Lunedì', 'Martedì', 'Mercoledì', 'Giovedì', 'Venerdì', 'Sabato'],
  ar: ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت']
};

export const nomeGiornoSettimana = (dataStr, currentLang) => {
  if (!dataStr) return '';
  const d = new Date(dataStr + 'T00:00:00');
  const giorni = GIORNI_SETTIMANA[currentLang] || GIORNI_SETTIMANA['it'];
  return giorni[d.getDay()];
};
