// ============================================================================
// AULA STUDIO — Vista Responsabile: appello per giorno/aula/fascia (giorno
// scelto con calendario popup, fascia scelta con selettore a chip così si
// vede solo quella fascia — niente più righe duplicate/miste), stato presenza
// scelto da un menu a tendina colorato, pallini a 3 colori (bianco/giallo/
// rosso) con la stessa logica di sempre (motivo obbligatorio, azione al 3°,
// rimozione riservata a Preside/Vice Preside IPI), legenda in popup (icona
// "i"), coda di approvazione richieste turno insegnanti, export con colonna
// insegnante di turno.
//
// Se la prop `restrizione` è presente, il componente è montato per un
// insegnante con accesso temporaneo confermato: aula/giorno/fascia sono
// bloccati su quei valori, i selettori sono nascosti, e le azioni (presenza,
// pallini) restano disabilitate finché non mancano meno di
// MINUTI_ANTICIPO_SBLOCCO_FASCIA minuti all'inizio della fascia.
// ============================================================================
import { useEffect, useMemo, useRef, useState } from 'react';
import { Modal, Platform, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';

import AulaStudioCalendarioPopup from './aula-studio-calendario-popup';
import {
  AZIONI_TERZO_PALLINO,
  aulaStudioTipoScuolaConsentito,
  MINUTI_ANTICIPO_SBLOCCO_FASCIA,
  TIPI_REGISTRO_AULA_STUDIO,
} from './aula-studio-constants';
import { numArabo, dataArabo } from '../../utils/numeri-arabo';
import {
  aggiornaStatoPresenza,
  aggiungiManualmenteAulaStudio,
  aggiungiPallinoRosso,
  caricaStoricoAulaStudio,
  assegnaTurno,
  avvisaPromossiAulaStudio,
  cancellaPrenotazioneAulaStudio,
  confermaTurno,
  creaBloccoAulaStudio,
  eliminaBloccoAulaStudio,
  rifiutaTurno,
  rimuoviPallino,
  scaduraTurno,
  useAulaStudioAule,
  useAulaStudioBlocchi,
  useAulaStudioConfig,
  useAulaStudioPrenotazioniGiorno,
  useAulaStudioSanzioni,
  useAulaStudioTurni,
} from './aula-studio-data';
import {
  AULA_STUDIO_CONFIG_DEFAULT,
  aggiungiGiorniLavorativi,
  calcolaChiaveStudente,
  calcolaSemestreCorrente,
  fasciaGiaIniziata,
  fasciaSbloccataAnticipo,
  fasciaTerminata,
  formattaSettimana,
  inizioSettimana,
  isGiornoLavorativo,
  nomeAulaStudio,
  NOMI_GIORNI_BREVI,
  oggiIso,
  parseFasciaStringa,
  spostaGiorno,
  StatoPresenzaAulaStudio,
} from './aula-studio-utils';
import { AulaStudioSharedProps, PrenotazioneAulaStudio, RichiestaTurno, SanzioneAulaStudio } from './aula-studio-types';

const STATI_PRESENZA: StatoPresenzaAulaStudio[] = ['Presente', 'Assente', 'In Ritardo', 'Uscito Anticipo'];

function coloreStatoPresenza(stato: StatoPresenzaAulaStudio, colors: Record<string, string>): { bg: string; fg: string; border?: string } {
  switch (stato) {
    case 'Presente':
      return { bg: colors.success, fg: '#FFFFFF' };
    case 'Assente':
      return { bg: colors.danger, fg: '#FFFFFF' };
    case 'In Ritardo':
      return { bg: colors.warning, fg: colors.warningText };
    case 'Uscito Anticipo':
      return { bg: '#FFFFFF', fg: '#1F2937', border: colors.border };
    default:
      return { bg: colors.surfaceAlt, fg: colors.textMuted, border: colors.border };
  }
}

/** Colore del pallino in base al conteggio nel semestre: 1°=bianco, 2°=giallo, 3°(o più)=rosso. */
function coloreConteggioPallini(n: number, colors: Record<string, string>): string {
  if (n >= 3) return colors.danger;
  if (n === 2) return colors.warning;
  return '#FFFFFF';
}

interface RestrizioneAppello {
  aulaId: string;
  data: string;
  fascia: string;
}

export default function AulaStudioResponsabileView(props: AulaStudioSharedProps & { restrizione?: RestrizioneAppello | null }) {
  const {
    db,
    user,
    userName,
    userRole,
    lang,
    isRTL,
    colors,
    t,
    mostraAlert,
    registraAttivita,
    inviaNotificaConPreferenza,
    scriviECondividiExcel,
    restrizione,
    richiestaTurnoDaAprireId,
    onRichiestaTurnoAperta,
    insegnantiAulaStudio,
  } = props;
  const styles = useMemo(() => getStyles(colors, isRTL), [colors, isRTL]);

  const { configPerAula } = useAulaStudioConfig(db);
  const { aule: auleTutte } = useAulaStudioAule(db);
  // Alcuni ruoli (Preside S. Base, Preside IPI, Vice Preside IPI) gestiscono solo
  // l'Aula Studio del proprio tipo di scuola: qui filtriamo l'elenco aule di
  // conseguenza, così selettore, aula di default e coda richieste turno mostrano
  // solo ciò che quel ruolo può effettivamente gestire.
  const tipoScuolaConsentito = aulaStudioTipoScuolaConsentito(userRole);
  const aule = tipoScuolaConsentito ? auleTutte.filter((a) => a.tipoScuola === tipoScuolaConsentito) : auleTutte;
  const [aulaId, setAulaId] = useState<string>(restrizione?.aulaId || '');
  const configAula = configPerAula[aulaId] || AULA_STUDIO_CONFIG_DEFAULT;
  const [dataSelezionata, setDataSelezionata] = useState<string>(restrizione?.data || oggiIso());
  const [fasciaSelezionata, setFasciaSelezionata] = useState<string | null>(restrizione?.fascia || null);
  const [giornoPopupAperto, setGiornoPopupAperto] = useState(false);
  const [legendaPopupAperto, setLegendaPopupAperto] = useState(false);
  const [turniPopupAperto, setTurniPopupAperto] = useState(false);
  const [assegnaAperto, setAssegnaAperto] = useState(false);
  const [assegnaInsegnanteUid, setAssegnaInsegnanteUid] = useState('');
  const [assegnaData, setAssegnaData] = useState(oggiIso());
  const [assegnaGiornoPopupAperto, setAssegnaGiornoPopupAperto] = useState(false);
  const [assegnaFasceScelte, setAssegnaFasceScelte] = useState<string[]>([]);
  const [assegnaInCorso, setAssegnaInCorso] = useState(false);
  const [assegnaInsegnanteDropdownAperto, setAssegnaInsegnanteDropdownAperto] = useState(false);
  const [assegnaInsegnanteRicerca, setAssegnaInsegnanteRicerca] = useState('');

  // Sceglie automaticamente la prima aula disponibile appena l'elenco (dinamico) è pronto.
  useEffect(() => {
    if (restrizione || aulaId || aule.length === 0) return;
    setAulaId(aule[0].id);
  }, [restrizione, aulaId, aule]);

  // Deep-link da una notifica di nuova richiesta turno: apre direttamente la coda di approvazione.
  useEffect(() => {
    if (!richiestaTurnoDaAprireId || restrizione) return;
    setSezione('turni');
    onRichiestaTurnoAperta?.();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [richiestaTurnoDaAprireId, restrizione]);

  const puoRimuoverePallini = userRole === 'presideIpi' || userRole === 'vicePresideIpi' || userRole === 'gestore';

  // Sceglie automaticamente la fascia più vicina non ancora iniziata (per oggi) o la prima del giorno (altre date).
  useEffect(() => {
    if (restrizione) {
      setFasciaSelezionata(restrizione.fascia);
      return;
    }
    if (!configAula || !configAula.fasce.length) return;
    const oggi = oggiIso();
    if (dataSelezionata === oggi) {
      const prossima = configAula.fasce.find((f) => !fasciaGiaIniziata(dataSelezionata, f));
      const scelta = prossima || configAula.fasce[configAula.fasce.length - 1];
      setFasciaSelezionata(`${scelta.inizio}-${scelta.fine}`);
    } else {
      setFasciaSelezionata(`${configAula.fasce[0].inizio}-${configAula.fasce[0].fine}`);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [aulaId, dataSelezionata, restrizione]);

  const { prenotazioni } = useAulaStudioPrenotazioniGiorno(db, aulaId, dataSelezionata);
  const { sanzioni } = useAulaStudioSanzioni(db);
  const { blocchi } = useAulaStudioBlocchi(db);
  const { turni } = useAulaStudioTurni(db);

  const semestreCorrente = calcolaSemestreCorrente(dataSelezionata, configAula.semestre1Inizio, configAula.semestre2Inizio);

  const palliniPerStudente = useMemo(() => {
    const mappa: Record<string, number> = {};
    sanzioni
      .filter((s) => s.semestre === semestreCorrente)
      .forEach((s) => {
        mappa[s.chiaveStudente] = (mappa[s.chiaveStudente] || 0) + 1;
      });
    return mappa;
  }, [sanzioni, semestreCorrente]);

  const ultimaSanzionePerStudente = useMemo(() => {
    const mappa: Record<string, SanzioneAulaStudio> = {};
    sanzioni
      .filter((s) => s.semestre === semestreCorrente)
      .forEach((s) => {
        if (!mappa[s.chiaveStudente] || s.timestamp > mappa[s.chiaveStudente].timestamp) {
          mappa[s.chiaveStudente] = s;
        }
      });
    return mappa;
  }, [sanzioni, semestreCorrente]);

  const bloccoPerStudente = useMemo(() => {
    const mappa: Record<string, string> = {};
    const oggi = oggiIso();
    blocchi
      .filter((b) => b.bloccatoFino >= oggi)
      .forEach((b) => {
        if (!mappa[b.chiaveStudente] || b.bloccatoFino > mappa[b.chiaveStudente]) {
          mappa[b.chiaveStudente] = b.bloccatoFino;
        }
      });
    return mappa;
  }, [blocchi]);

  const gruppiPerFascia = useMemo(() => {
    const fasceConfigurate = configAula.fasce.map((f) => `${f.inizio}-${f.fine}`);
    const fasceExtra = Array.from(new Set(prenotazioni.map((p) => p.fascia))).filter((f) => !fasceConfigurate.includes(f));
    const tutteFasce = [...fasceConfigurate, ...fasceExtra];
    return tutteFasce.map((fasciaStr) => ({
      fascia: fasciaStr,
      studenti: prenotazioni
        .filter((p) => p.fascia === fasciaStr)
        .sort((a, b) => `${a.classe}${a.numero}`.localeCompare(`${b.classe}${b.numero}`)),
    }));
  }, [configAula.fasce, prenotazioni]);

  // Solo la fascia selezionata è mostrata nella tabella principale (niente più righe miste/duplicate tra fasce).
  const righeTabella = useMemo(
    () => gruppiPerFascia.find((g) => g.fascia === fasciaSelezionata)?.studenti || [],
    [gruppiPerFascia, fasciaSelezionata]
  );

  // Azioni consentite: sempre per un gestore reale; per un insegnante con accesso a turno, solo da
  // MINUTI_ANTICIPO_SBLOCCO_FASCIA minuti prima dell'inizio della propria fascia confermata.
  // Ricontrollo ogni 30 secondi, così i pulsanti si sbloccano da soli all'orario giusto.
  const [orologio, setOrologio] = useState(0);
  useEffect(() => {
    if (!restrizione) return;
    const id = setInterval(() => setOrologio((x) => x + 1), 30000);
    return () => clearInterval(id);
  }, [restrizione]);
  const azioniConsentite = useMemo(() => {
    if (!restrizione) return true;
    const f = parseFasciaStringa(restrizione.fascia);
    if (!f) return true;
    return fasciaSbloccataAnticipo(restrizione.data, f, MINUTI_ANTICIPO_SBLOCCO_FASCIA);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [restrizione, orologio]);

  // ---- Cambio stato presenza (menu a tendina colorato) ----
  const [dropdownPresenzaId, setDropdownPresenzaId] = useState<string | null>(null);

  const cambiaPresenza = async (p: PrenotazioneAulaStudio, stato: StatoPresenzaAulaStudio) => {
    setDropdownPresenzaId(null);
    try {
      await aggiornaStatoPresenza(db, p.id, stato);
      await registraAttivita(
        TIPI_REGISTRO_AULA_STUDIO.PRESENZA_AGGIORNATA,
        `${p.nome} ${p.cognome} (${p.classe}, n. ${p.numero}) → ${stato} — ${p.aulaNome} ${p.data} ${p.fascia}`
      );
    } catch (e: any) {
      mostraAlert(t('errore', lang), e?.message || t('aulaStudioErroreGenerico', lang));
    }
  };

  // ---- Aggiunta manuale ----
  const [modaleAggiungiAperto, setModaleAggiungiAperto] = useState(false);
  const [formFascia, setFormFascia] = useState<string>('');
  const [formNome, setFormNome] = useState('');
  const [formCognome, setFormCognome] = useState('');
  const [formClasse, setFormClasse] = useState('');
  const [formNumero, setFormNumero] = useState('');

  const apriModaleAggiungi = () => {
    setFormFascia(fasciaSelezionata || (configAula.fasce[0] ? `${configAula.fasce[0].inizio}-${configAula.fasce[0].fine}` : ''));
    setModaleAggiungiAperto(true);
  };

  const confermaAggiungiManuale = async () => {
    if (!formNome.trim() || !formCognome.trim() || !formClasse.trim() || !formNumero.trim() || !formFascia) {
      mostraAlert(t('attenzione', lang), t('aulaStudioCompilaDatiStudente', lang));
      return;
    }
    const aula = aule.find((a) => a.id === aulaId);
    if (!aula) return;
    const chiave = calcolaChiaveStudente(formClasse, formNumero);
    await aggiungiManualmenteAulaStudio(db, aulaId, aula.nome, dataSelezionata, formFascia, {
      nome: formNome.trim(),
      cognome: formCognome.trim(),
      classe: formClasse.trim(),
      numero: formNumero.trim(),
      chiaveStudente: chiave,
      utenteUid: null,
      utenteEmail: null,
    });
    await registraAttivita(
      TIPI_REGISTRO_AULA_STUDIO.AGGIUNTA_MANUALE,
      `${formNome.trim()} ${formCognome.trim()} (${formClasse.trim()}, n. ${formNumero.trim()}) aggiunto/a manualmente — ${aula.nome} ${dataSelezionata} ${formFascia}`
    );
    setFormNome('');
    setFormCognome('');
    setFormClasse('');
    setFormNumero('');
    setModaleAggiungiAperto(false);
  };

  // ---- Pallino (stessa logica di sempre: motivo obbligatorio, azione al 3°) ----
  const [modalePallino, setModalePallino] = useState<PrenotazioneAulaStudio | null>(null);
  const [motivoPallino, setMotivoPallino] = useState('');
  const [studenteAzione, setStudenteAzione] = useState<PrenotazioneAulaStudio | null>(null); // apre le 3 azioni al 3° pallino
  const [giorniBlocco, setGiorniBlocco] = useState('5');
  const [modaleRimuoviPallino, setModaleRimuoviPallino] = useState<PrenotazioneAulaStudio | null>(null);
  const [storicoPalliniStudente, setStoricoPalliniStudente] = useState<PrenotazioneAulaStudio | null>(null);

  // ---- Storico pallini (popup di sola lettura, aperto toccando la pallina di uno studente) ----
  const sanzioniStoricoStudente = useMemo(() => {
    if (!storicoPalliniStudente) return [];
    return sanzioni
      .filter((s) => s.chiaveStudente === storicoPalliniStudente.chiaveStudente && s.semestre === semestreCorrente)
      .sort((a, b) => a.timestamp - b.timestamp);
  }, [sanzioni, storicoPalliniStudente, semestreCorrente]);

  // Tutti i blocchi attualmente attivi per lo studente (di norma uno solo, ma "sblocca" li rimuove tutti per sicurezza).
  const blocchiAttiviStoricoStudente = useMemo(() => {
    if (!storicoPalliniStudente) return [];
    const oggi = oggiIso();
    return blocchi
      .filter((b) => b.chiaveStudente === storicoPalliniStudente.chiaveStudente && b.bloccatoFino >= oggi)
      .sort((a, b) => b.timestamp - a.timestamp);
  }, [blocchi, storicoPalliniStudente]);

  const bloccoAttivoStoricoStudente = blocchiAttiviStoricoStudente[0] || null;

  const [sbloccoInCorso, setSbloccoInCorso] = useState(false);

  const sbloccaStoricoStudente = async () => {
    if (blocchiAttiviStoricoStudente.length === 0) return;
    setSbloccoInCorso(true);
    try {
      await Promise.all(blocchiAttiviStoricoStudente.map((b) => eliminaBloccoAulaStudio(db, b.id)));
      await registraAttivita(
        TIPI_REGISTRO_AULA_STUDIO.AZIONE_TERZO_PALLINO,
        `${storicoPalliniStudente?.nome} ${storicoPalliniStudente?.cognome} — blocco rimosso manualmente`
      );
    } catch (e: any) {
      mostraAlert(t('errore', lang), e?.message || t('aulaStudioErroreGenerico', lang));
    } finally {
      setSbloccoInCorso(false);
    }
  };

  const confermaPallino = async () => {
    if (!modalePallino || !motivoPallino.trim()) {
      mostraAlert(t('attenzione', lang), t('aulaStudioMotivoObbligatorio', lang));
      return;
    }
    const p = modalePallino;
    await aggiungiPallinoRosso(db, {
      chiaveStudente: p.chiaveStudente,
      nome: p.nome,
      cognome: p.cognome,
      classe: p.classe,
      numero: p.numero,
      data: dataSelezionata,
      motivo: motivoPallino.trim(),
      semestre: semestreCorrente,
      creatoDaUid: user?.uid || '',
      creatoDaNome: userName,
      timestamp: Date.now(),
    });
    await registraAttivita(
      TIPI_REGISTRO_AULA_STUDIO.PALLINO_ROSSO,
      `Pallino a ${p.nome} ${p.cognome} (${p.classe}, n. ${p.numero}): ${motivoPallino.trim()}`
    );
    const nuovoConteggio = (palliniPerStudente[p.chiaveStudente] || 0) + 1;
    setModalePallino(null);
    setMotivoPallino('');
    if (nuovoConteggio >= 3) {
      setStudenteAzione(p);
    }
  };

  const confermaRimozionePallino = async () => {
    if (!modaleRimuoviPallino) return;
    const p = modaleRimuoviPallino;
    const sanzione = ultimaSanzionePerStudente[p.chiaveStudente];
    setModaleRimuoviPallino(null);
    if (!sanzione) return;
    await rimuoviPallino(db, sanzione.id);
    await registraAttivita(
      TIPI_REGISTRO_AULA_STUDIO.RIMOZIONE_PALLINO,
      `Pallino rimosso a ${p.nome} ${p.cognome} (${p.classe}, n. ${p.numero})`
    );
  };

  // "Rifiuta" toglie il posto: ha senso solo per una prenotazione non ancora finita (mai per lo storico).
  const prenotazioneGiaFinita = (p: PrenotazioneAulaStudio) => {
    const f = parseFasciaStringa(p.fascia);
    return f ? fasciaTerminata(p.data, f) : true;
  };

  const eseguiAzioneTerzoPallino = async (azione: (typeof AZIONI_TERZO_PALLINO)[keyof typeof AZIONI_TERZO_PALLINO]) => {
    if (!studenteAzione) return;
    const p = studenteAzione;
    try {
      // Se lo studente ha già un blocco attivo (es. si sta cambiando provvedimento dal popup storico
      // pallini), lo rimuove prima di applicare la nuova scelta, così non restano blocchi vecchi/duplicati.
      const oggi = oggiIso();
      const blocchiAttiviStudente = blocchi.filter((b) => b.chiaveStudente === p.chiaveStudente && b.bloccatoFino >= oggi);
      if (blocchiAttiviStudente.length > 0 && (azione === AZIONI_TERZO_PALLINO.BLOCCA || azione === AZIONI_TERZO_PALLINO.ALTRA_POSSIBILITA)) {
        await Promise.all(blocchiAttiviStudente.map((b) => eliminaBloccoAulaStudio(db, b.id)));
      }
      if (azione === AZIONI_TERZO_PALLINO.BLOCCA) {
        const n = parseInt(giorniBlocco, 10) || 1;
        const bloccatoFino = aggiungiGiorniLavorativi(oggiIso(), n, configAula.ferieExtra);
        await creaBloccoAulaStudio(db, {
          chiaveStudente: p.chiaveStudente,
          nome: `${p.nome} ${p.cognome}`,
          classe: p.classe,
          numero: p.numero,
          bloccatoFino,
          motivo: t('aulaStudioMotivoBloccoAutomatico', lang, 3),
          azione: 'blocco',
          creatoDaUid: user?.uid || '',
          creatoDaNome: userName,
          timestamp: Date.now(),
        });
      } else if (azione === AZIONI_TERZO_PALLINO.RIFIUTA && !prenotazioneGiaFinita(p)) {
        // Il posto liberato va al primo in lista d'attesa: avvisarlo, come quando si ritira uno studente.
        const promosso = await cancellaPrenotazioneAulaStudio(db, p.id);
        if (promosso) {
          await registraAttivita(
            TIPI_REGISTRO_AULA_STUDIO.PROMOZIONE_WAITLIST,
            `${promosso.aulaNome} il ${promosso.data} fascia ${promosso.fascia} — ${promosso.nome} ${promosso.cognome} promosso/a da lista d'attesa`
          );
          await avvisaPromossiAulaStudio(db, [promosso]);
        }
      }
      // ALTRA_POSSIBILITA: nessun blocco attivo (rimosso sopra se presente), solo registro attività.
      await registraAttivita(
        TIPI_REGISTRO_AULA_STUDIO.AZIONE_TERZO_PALLINO,
        `${p.nome} ${p.cognome} (${p.classe}, n. ${p.numero}) — azione: ${azione}`
      );
    } catch (e: any) {
      mostraAlert(t('errore', lang), e?.message || t('aulaStudioErroreGenerico', lang));
    } finally {
      setStudenteAzione(null);
      setGiorniBlocco('5');
    }
  };

  // ---- Richieste turno insegnanti: coda di approvazione (segreteria/preside/vice preside/direttore) ----
  const richiesteInAttesa = useMemo(
    () =>
      turni
        .filter((r) => r.stato === 'in attesa' && aule.some((a) => a.id === r.aulaId))
        .sort((a, b) => a.creatoTimestamp - b.creatoTimestamp),
    [turni, aule]
  );

  // Un solo tocco alla volta su Conferma/Rifiuta (niente notifiche doppie), con messaggio se qualcosa va storto.
  const [decisioneInCorso, setDecisioneInCorso] = useState<string | null>(null);
  const decidiTurno = async (r: RichiestaTurno, esito: 'confermata' | 'rifiutata') => {
    if (decisioneInCorso) return;
    setDecisioneInCorso(r.id);
    try {
      await decidiTurnoEsegui(r, esito);
    } catch (e: any) {
      mostraAlert(t('errore', lang), e?.message || t('aulaStudioErroreGenerico', lang));
    } finally {
      setDecisioneInCorso(null);
    }
  };
  const decidiTurnoEsegui = async (r: RichiestaTurno, esito: 'confermata' | 'rifiutata') => {
    if (esito === 'confermata') {
      await confermaTurno(db, r.id, user?.uid || '', userName);
    } else {
      await rifiutaTurno(db, r.id, user?.uid || '', userName);
    }
    await registraAttivita(
      esito === 'confermata' ? TIPI_REGISTRO_AULA_STUDIO.CONFERMA_TURNO : TIPI_REGISTRO_AULA_STUDIO.RIFIUTO_TURNO,
      `${r.insegnanteNome} — ${r.aulaNome} ${r.data} ${r.fasce.join(', ')}`
    );
    await inviaNotificaConPreferenza(
      r.insegnanteUid,
      'esito_turno_aula_studio',
      esito === 'confermata'
        ? lang === 'ar'
          ? 'تم تأكيد طلب الدور'
          : 'Richiesta turno confermata'
        : lang === 'ar'
        ? 'تم رفض طلب الدور'
        : 'Richiesta turno rifiutata',
      `${r.aulaNome} — ${r.data} — ${r.fasce.join(', ')}`,
      { richiestaTurnoId: r.id }
    );
  };

  // ---- Assegnazione diretta di un turno a un insegnante (senza attendere una sua richiesta) ----
  const apriAssegna = () => {
    setAssegnaInsegnanteUid('');
    setAssegnaData(oggiIso());
    setAssegnaFasceScelte([]);
    setAssegnaAperto(true);
  };

  const toggleAssegnaFascia = (fasciaStr: string) => {
    setAssegnaFasceScelte((prev) => (prev.includes(fasciaStr) ? prev.filter((f) => f !== fasciaStr) : [...prev, fasciaStr]));
  };

  const insegnantiFiltrati = useMemo(() => {
    const query = assegnaInsegnanteRicerca.trim().toLowerCase();
    const lista = insegnantiAulaStudio || [];
    if (!query) return lista;
    return lista.filter((i) => i.nome.toLowerCase().includes(query));
  }, [insegnantiAulaStudio, assegnaInsegnanteRicerca]);

  const confermaAssegnaTurno = async () => {
    const insegnante = (insegnantiAulaStudio || []).find((i) => i.uid === assegnaInsegnanteUid);
    if (!insegnante || !aulaCorrente || assegnaFasceScelte.length === 0) {
      mostraAlert(t('attenzione', lang), lang === 'ar' ? 'اكمل كل الحقول' : 'Completa tutti i campi.');
      return;
    }
    setAssegnaInCorso(true);
    try {
      const id = await assegnaTurno(
        db,
        {
          insegnanteUid: insegnante.uid,
          insegnanteNome: insegnante.nome,
          insegnanteEmail: insegnante.email,
          aulaId: aulaCorrente.id,
          aulaNome: aulaCorrente.nome,
          data: assegnaData,
          fasce: assegnaFasceScelte,
        },
        user?.uid || '',
        userName
      );
      await registraAttivita(
        TIPI_REGISTRO_AULA_STUDIO.CONFERMA_TURNO,
        `${insegnante.nome} — ${aulaCorrente.nome} ${assegnaData} ${assegnaFasceScelte.join(', ')} (assegnato direttamente)`
      );
      await inviaNotificaConPreferenza(
        insegnante.uid,
        'esito_turno_aula_studio',
        lang === 'ar' ? 'تم تعيين مناوبة لك' : 'Ti è stato assegnato un turno',
        `${aulaCorrente.nome} — ${assegnaData} — ${assegnaFasceScelte.join(', ')}`,
        { richiestaTurnoId: id }
      );
      setAssegnaAperto(false);
      setTurniPopupAperto(false);
      mostraAlert('', lang === 'ar' ? 'تم تعيين المناوبة' : 'Turno assegnato.');
    } finally {
      setAssegnaInCorso(false);
    }
  };

  // Scadenza automatica: se nessuno decide entro la fine dell'ultima fascia richiesta, la richiesta scade
  // e viene inviata comunque una notifica all'insegnante (best-effort, lato client).
  const scaduteProcessate = useRef<Set<string>>(new Set());
  useEffect(() => {
    const adesso = new Date();
    turni
      .filter((r) => r.stato === 'in attesa')
      .forEach((r) => {
        if (scaduteProcessate.current.has(r.id)) return;
        const tutteTerminate = r.fasce.every((fStr) => {
          const f = parseFasciaStringa(fStr);
          return f ? fasciaTerminata(r.data, f, adesso) : true;
        });
        if (!tutteTerminate) return;
        scaduteProcessate.current.add(r.id);
        scaduraTurno(db, r.id)
          .then(() => {
            registraAttivita(
              TIPI_REGISTRO_AULA_STUDIO.SCADENZA_TURNO,
              `${r.insegnanteNome} — ${r.aulaNome} ${r.data} ${r.fasce.join(', ')}`
            );
            inviaNotificaConPreferenza(
              r.insegnanteUid,
              'esito_turno_aula_studio',
              lang === 'ar' ? 'انتهت صلاحية طلب الدور' : 'Richiesta turno scaduta',
              `${r.aulaNome} — ${r.data} — ${r.fasce.join(', ')}`
            );
          })
          .catch(() => {});
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [turni]);

  // Nota: l'esportazione Excel di questa schermata si fa ora da Impostazioni → Esporta
  // (vedi aula-studio-esporta-panel.tsx), non più da un pulsante qui.

  const aulaCorrente = aule.find((a) => a.id === aulaId);

  // ---- Nuova pagina: tre sezioni sempre visibili (Oggi · Turni · Storico) ----
  const [sezione, setSezione] = useState<'oggi' | 'turni' | 'storico'>('oggi');
  const [confermaTuttiAperto, setConfermaTuttiAperto] = useState(false);
  const [settimanaTurni, setSettimanaTurni] = useState<string>(inizioSettimana(oggiIso()));
  const [storicoPrenotazioni, setStoricoPrenotazioni] = useState<PrenotazioneAulaStudio[] | null>(null);
  const [ricercaStudente, setRicercaStudente] = useState('');
  const [studenteStoricoChiave, setStudenteStoricoChiave] = useState<string | null>(null);

  // Riepilogo del giorno (tutte le fasce, solo prenotazioni confermate).
  const conteggiGiorno = useMemo(() => {
    const confermate = prenotazioni.filter((p) => p.stato === 'Confermata');
    return {
      prenotati: confermate.length,
      presenti: confermate.filter((p) => p.statoPresenza === 'Presente' || p.statoPresenza === 'In Ritardo' || p.statoPresenza === 'Uscito Anticipo').length,
      assenti: confermate.filter((p) => p.statoPresenza === 'Assente').length,
      daSegnare: confermate.filter((p) => p.statoPresenza === 'Non verificato').length,
    };
  }, [prenotazioni]);

  const confermateFascia = useMemo(() => righeTabella.filter((p) => p.stato === 'Confermata'), [righeTabella]);
  const attesaFascia = useMemo(
    () => righeTabella.filter((p) => p.stato === 'In attesa').sort((a, b) => a.timestampCreazione - b.timestampCreazione),
    [righeTabella]
  );
  const insegnantiDiTurno = useMemo(
    () =>
      turni
        .filter((r) => r.stato === 'confermata' && r.aulaId === aulaId && r.data === dataSelezionata && !!fasciaSelezionata && r.fasce.includes(fasciaSelezionata))
        .map((r) => r.insegnanteNome),
    [turni, aulaId, dataSelezionata, fasciaSelezionata]
  );

  // Toccare di nuovo lo stato già scelto lo toglie (torna "da segnare"): così un tocco sbagliato si corregge subito.
  const toccaPresenza = (p: PrenotazioneAulaStudio, stato: StatoPresenzaAulaStudio) => {
    if (!azioniConsentite) return;
    cambiaPresenza(p, p.statoPresenza === stato ? 'Non verificato' : stato);
  };

  const segnaTuttiPresenti = async () => {
    setConfermaTuttiAperto(false);
    const daSegnare = confermateFascia.filter((p) => p.statoPresenza === 'Non verificato');
    if (daSegnare.length === 0) return;
    try {
      await Promise.all(daSegnare.map((p) => aggiornaStatoPresenza(db, p.id, 'Presente')));
      await registraAttivita(
        TIPI_REGISTRO_AULA_STUDIO.PRESENZA_AGGIORNATA,
        `${daSegnare.length} studenti segnati presenti insieme — ${aulaCorrente?.nome || aulaId} ${dataSelezionata} ${fasciaSelezionata}`
      );
    } catch (e: any) {
      mostraAlert(t('errore', lang), e?.message || t('aulaStudioErroreGenerico', lang));
    }
  };

  // ---- Turni: griglia della settimana per l'aula scelta ----
  const giorniSettimanaTurni = useMemo(
    () => Array.from({ length: 7 }, (_, i) => spostaGiorno(settimanaTurni, i)).filter((g) => isGiornoLavorativo(g, configAula.ferieExtra)),
    [settimanaTurni, configAula.ferieExtra]
  );
  const turniCella = (data: string, fasciaStr: string) =>
    turni.filter((r) => r.aulaId === aulaId && r.data === data && r.fasce.includes(fasciaStr) && (r.stato === 'confermata' || r.stato === 'in attesa'));
  const cognomeBreve = (nome: string) => (nome || '').trim().split(' ').slice(-1)[0] || nome;
  const nomeGiornoBreve = (iso: string) => {
    const d = new Date(Number(iso.substring(0, 4)), Number(iso.substring(5, 7)) - 1, Number(iso.substring(8, 10)));
    return (NOMI_GIORNI_BREVI[lang] || NOMI_GIORNI_BREVI.it)[(d.getDay() + 6) % 7];
  };
  const giornoMese = (iso: string) => numArabo(`${iso.substring(8, 10)}/${iso.substring(5, 7)}`, lang);
  const apriAssegnaCella = (data: string, fasciaStr: string) => {
    setAssegnaInsegnanteUid('');
    setAssegnaData(data);
    setAssegnaFasceScelte([fasciaStr]);
    setAssegnaAperto(true);
    setTurniPopupAperto(true);
  };

  // ---- Storico: solo l'anno scolastico in corso (a settembre si riparte da zero), caricato solo quando si apre ----
  const inizioAnnoScolastico = useMemo(() => {
    const oggi = oggiIso();
    const anno = Number(oggi.substring(0, 4));
    const s1 = configAula.semestre1Inizio || '09-01';
    return oggi.substring(5) >= s1 ? `${anno}-${s1}` : `${anno - 1}-${s1}`;
  }, [configAula.semestre1Inizio]);

  useEffect(() => {
    if (sezione !== 'storico' || !aulaId || restrizione) return;
    let annullato = false;
    setStoricoPrenotazioni(null);
    setStudenteStoricoChiave(null);
    caricaStoricoAulaStudio(db, aulaId)
      .then((lista) => {
        if (!annullato) setStoricoPrenotazioni(lista.filter((p) => p.stato === 'Confermata' && p.data >= inizioAnnoScolastico));
      })
      .catch(() => {
        if (!annullato) setStoricoPrenotazioni([]);
      });
    return () => {
      annullato = true;
    };
  }, [sezione, aulaId, db, restrizione, inizioAnnoScolastico]);

  const giorniStorico = useMemo(() => {
    const perGiorno: Record<string, PrenotazioneAulaStudio[]> = {};
    (storicoPrenotazioni || []).forEach((p) => {
      (perGiorno[p.data] = perGiorno[p.data] || []).push(p);
    });
    const oggi = oggiIso();
    return Object.keys(perGiorno)
      .filter((data) => data < oggi)
      .sort((a, b) => b.localeCompare(a))
      .map((data) => {
        const lista = perGiorno[data];
        const insegnanti = Array.from(
          new Set(turni.filter((r) => r.stato === 'confermata' && r.aulaId === aulaId && r.data === data).map((r) => cognomeBreve(r.insegnanteNome)))
        );
        return {
          data,
          prenotati: lista.length,
          presenti: lista.filter((p) => p.statoPresenza === 'Presente' || p.statoPresenza === 'In Ritardo' || p.statoPresenza === 'Uscito Anticipo').length,
          assenti: lista.filter((p) => p.statoPresenza === 'Assente').length,
          insegnanti,
        };
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [storicoPrenotazioni, turni, aulaId]);

  const studentiStorico = useMemo(() => {
    const mappa: Record<string, { chiave: string; nome: string; cognome: string; classe: string; numero: string; prenotazioni: PrenotazioneAulaStudio[] }> = {};
    (storicoPrenotazioni || []).forEach((p) => {
      if (!mappa[p.chiaveStudente]) {
        mappa[p.chiaveStudente] = { chiave: p.chiaveStudente, nome: p.nome, cognome: p.cognome, classe: p.classe, numero: p.numero, prenotazioni: [] };
      }
      mappa[p.chiaveStudente].prenotazioni.push(p);
    });
    return Object.values(mappa).map((s) => ({
      ...s,
      prenotazioni: s.prenotazioni.sort((a, b) => b.data.localeCompare(a.data)),
      presenti: s.prenotazioni.filter((p) => p.statoPresenza === 'Presente' || p.statoPresenza === 'In Ritardo' || p.statoPresenza === 'Uscito Anticipo').length,
      assenti: s.prenotazioni.filter((p) => p.statoPresenza === 'Assente').length,
      ritardi: s.prenotazioni.filter((p) => p.statoPresenza === 'In Ritardo').length,
    }));
  }, [storicoPrenotazioni]);

  const classificaAssenze = useMemo(
    () => studentiStorico.filter((s) => s.assenti > 0).sort((a, b) => b.assenti - a.assenti).slice(0, 10),
    [studentiStorico]
  );
  const risultatiRicerca = useMemo(() => {
    const q = ricercaStudente.trim().toLowerCase();
    if (!q) return [];
    return studentiStorico.filter((s) => `${s.nome} ${s.cognome} ${s.cognome} ${s.nome} ${s.classe}`.toLowerCase().includes(q)).slice(0, 8);
  }, [studentiStorico, ricercaStudente]);
  const studenteStorico = studentiStorico.find((s) => s.chiave === studenteStoricoChiave) || null;

  const etichettaPresenza = (stato: StatoPresenzaAulaStudio) =>
    stato === 'Non verificato' ? (lang === 'ar' ? 'لم يُسجَّل' : 'non segnato') : t(`aulaStudioPresenza${stato.replace(/\s/g, '')}`, lang);
  const etichettaBreve = (stato: StatoPresenzaAulaStudio) => {
    if (lang === 'ar') return t(`aulaStudioPresenza${stato.replace(/\s/g, '')}`, lang);
    return stato === 'Presente' ? 'Presente' : stato === 'Assente' ? 'Assente' : stato === 'In Ritardo' ? 'Ritardo' : 'Uscito';
  };

  // ---- Aspetto: righe che seguono la lingua, colori delle presenze, caselle del riepilogo ----
  const dir = isRTL ? 'row-reverse' : 'row';
  const frecciaIndietro = isRTL ? '›' : '‹';
  const frecciaAvanti = isRTL ? '‹' : '›';
  const temaScuro = colors.bg === '#151E2E';
  // Testo sopra un colore pieno: scuro nel tema scuro (colori chiari), bianco nel tema chiaro.
  const testoSuColore = temaScuro ? '#0F172A' : '#FFFFFF';
  const tintaPresenza = (stato: StatoPresenzaAulaStudio) =>
    stato === 'Presente'
      ? colors.success
      : stato === 'Assente'
        ? colors.danger
        : stato === 'In Ritardo'
          ? colors.warning
          : temaScuro
            ? '#60A5FA'
            : '#2F6FB0';
  const testoSuTinta = (stato: StatoPresenzaAulaStudio) => (stato === 'In Ritardo' ? colors.warningText : testoSuColore);
  const letteraPresenza = (stato: StatoPresenzaAulaStudio) => {
    if (lang === 'ar') return stato === 'Presente' ? 'ح' : stato === 'Assente' ? 'غ' : stato === 'In Ritardo' ? 'ت' : 'خ';
    return stato === 'Presente' ? 'P' : stato === 'Assente' ? 'A' : stato === 'In Ritardo' ? 'R' : 'U';
  };
  const casellaStat = (numero: number, etichetta: string, colore?: string) => (
    <View
      style={[
        styles.casellaStat,
        colore ? (isRTL ? { borderRightWidth: 3, borderRightColor: colore } : { borderLeftWidth: 3, borderLeftColor: colore }) : null,
      ]}
    >
      <Text style={[styles.casellaStatNumero, colore ? { color: colore } : null]}>{numArabo(numero, lang)}</Text>
      <Text style={styles.casellaStatEtichetta}>{etichetta}</Text>
    </View>
  );

  return (
    <ScrollView style={styles.container} contentContainerStyle={{ padding: 16 }}>
      <View style={styles.contenutoWrap}>
        <View style={styles.rigaTitolo}>
          <Text style={styles.titolo}>{restrizione ? t('aulaStudioTitoloAppello', lang) : lang === 'ar' ? 'قاعة الدراسة' : 'Aula Studio'}</Text>
          <TouchableOpacity accessibilityRole="button" style={styles.iconaTonda} onPress={() => setLegendaPopupAperto(true)}>
            <Text style={styles.iconaTondaText}>ⓘ</Text>
          </TouchableOpacity>
        </View>

        {restrizione ? (
          <View style={styles.bannerRestrizione}>
            <Text style={styles.bannerRestrizioneText}>
              {(lang === 'ar' ? 'وصول مؤكَّد: ' : 'Accesso confermato: ') +
                `${nomeAulaStudio(aulaCorrente, lang) || aulaId} — ${dataArabo(dataSelezionata, lang)} — ${numArabo(restrizione.fascia, lang)}`}
            </Text>
            {!azioniConsentite && (
              <Text style={styles.bannerRestrizioneSub}>
                {lang === 'ar'
                  ? `الإجراءات متاحة قبل ${numArabo(MINUTI_ANTICIPO_SBLOCCO_FASCIA, lang)} دقائق من بداية الحصة`
                  : `Azioni disponibili da ${MINUTI_ANTICIPO_SBLOCCO_FASCIA} minuti prima dell'inizio della fascia.`}
              </Text>
            )}
          </View>
        ) : (
          <>
            {/* Tre sezioni, sempre visibili, in un'unica barra */}
            <View style={[styles.segmento, { flexDirection: dir }]}>
              {(
                [
                  ['oggi', lang === 'ar' ? 'اليوم' : 'Oggi'],
                  ['turni', lang === 'ar' ? 'المناوبات' : 'Turni'],
                  ['storico', lang === 'ar' ? 'السجل' : 'Storico'],
                ] as const
              ).map(([k, etichetta]) => (
                <TouchableOpacity accessibilityRole="button" key={k} style={[styles.segmentoVoce, sezione === k && styles.segmentoVoceAttiva]} onPress={() => setSezione(k)}>
                  <Text style={[styles.segmentoTesto, sezione === k && styles.segmentoTestoAttivo]}>{etichetta}</Text>
                  {k === 'turni' && richiesteInAttesa.length > 0 && (
                    <View style={styles.badgeSezione}>
                      <Text style={styles.badgeSezioneText}>{numArabo(richiesteInAttesa.length, lang)}</Text>
                    </View>
                  )}
                </TouchableOpacity>
              ))}
            </View>

            {richiesteInAttesa.length > 0 && sezione !== 'turni' && (
              <TouchableOpacity accessibilityRole="button" style={styles.bannerRichieste} onPress={() => setSezione('turni')}>
                <Text style={styles.bannerRichiesteText}>
                  {lang === 'ar'
                    ? `${numArabo(richiesteInAttesa.length, lang)} طلبات مناوبة بانتظار التأكيد ›`
                    : `${richiesteInAttesa.length} ${richiesteInAttesa.length === 1 ? 'richiesta' : 'richieste'} di turno da confermare ›`}
                </Text>
              </TouchableOpacity>
            )}

            {/* Aule a sinistra, giorno (Oggi) o settimana (Turni) a destra: stessa altezza per tutto */}
            <View style={[styles.rigaFiltri, { flexDirection: dir }]}>
              <View style={[styles.gruppoFiltri, { flexDirection: dir }]}>
                {aule.map((a) => (
                  <TouchableOpacity accessibilityRole="button" key={a.id} style={[styles.chip, aulaId === a.id && styles.chipAttivo]} onPress={() => setAulaId(a.id)}>
                    <Text style={[styles.chipTesto, aulaId === a.id && styles.chipTestoAttivo]}>{nomeAulaStudio(a, lang)}</Text>
                  </TouchableOpacity>
                ))}
              </View>
              {sezione === 'oggi' && (
                <View style={[styles.gruppoFiltri, { flexDirection: dir }]}>
                  <TouchableOpacity accessibilityRole="button" style={styles.chipFreccia} onPress={() => setDataSelezionata(spostaGiorno(dataSelezionata, -1))}>
                    <Text style={styles.chipTesto}>{frecciaIndietro}</Text>
                  </TouchableOpacity>
                  <TouchableOpacity accessibilityRole="button" style={[styles.chip, styles.chipGiorno]} onPress={() => setGiornoPopupAperto(true)}>
                    <Text style={styles.chipTesto}>
                      📅 {dataSelezionata === oggiIso() ? `${t('oggi', lang) || 'Oggi'} · ` : ''}
                      {nomeGiornoBreve(dataSelezionata)} {giornoMese(dataSelezionata)}
                    </Text>
                  </TouchableOpacity>
                  <TouchableOpacity accessibilityRole="button" style={styles.chipFreccia} onPress={() => setDataSelezionata(spostaGiorno(dataSelezionata, 1))}>
                    <Text style={styles.chipTesto}>{frecciaAvanti}</Text>
                  </TouchableOpacity>
                </View>
              )}
              {sezione === 'turni' && (
                <View style={[styles.gruppoFiltri, { flexDirection: dir }]}>
                  <TouchableOpacity accessibilityRole="button" style={styles.chipFreccia} onPress={() => setSettimanaTurni((s) => spostaGiorno(s, -7))}>
                    <Text style={styles.chipTesto}>{frecciaIndietro}</Text>
                  </TouchableOpacity>
                  <View style={[styles.chip, styles.chipGiorno]}>
                    <Text style={styles.chipTesto}>{numArabo(formattaSettimana(settimanaTurni, lang), lang)}</Text>
                  </View>
                  <TouchableOpacity accessibilityRole="button" style={styles.chipFreccia} onPress={() => setSettimanaTurni((s) => spostaGiorno(s, 7))}>
                    <Text style={styles.chipTesto}>{frecciaAvanti}</Text>
                  </TouchableOpacity>
                </View>
              )}
            </View>
          </>
        )}

        {/* ================= OGGI (appello) ================= */}
        {(restrizione || sezione === 'oggi') && (
          <>
            {!restrizione && (
              <>
                {dataSelezionata !== oggiIso() && (
                  <TouchableOpacity accessibilityRole="button" style={{ alignSelf: isRTL ? 'flex-start' : 'flex-end', marginTop: -4, marginBottom: 10 }} onPress={() => setDataSelezionata(oggiIso())}>
                    <Text style={styles.linkTesto}>{lang === 'ar' ? 'العودة إلى اليوم' : 'Torna a oggi'}</Text>
                  </TouchableOpacity>
                )}
                <AulaStudioCalendarioPopup
                  visible={giornoPopupAperto}
                  onClose={() => setGiornoPopupAperto(false)}
                  dataSelezionata={dataSelezionata}
                  onSeleziona={(d) => setDataSelezionata(d)}
                  colors={colors}
                  lang={lang}
                  titolo={t('aulaStudioScegliGiorno', lang)}
                />

                <View style={[styles.rigaStat, { flexDirection: dir }]}>
                  {casellaStat(conteggiGiorno.prenotati, lang === 'ar' ? 'محجوز' : 'Prenotati')}
                  {casellaStat(conteggiGiorno.presenti, lang === 'ar' ? 'حاضر' : 'Presenti', colors.success)}
                  {casellaStat(conteggiGiorno.assenti, lang === 'ar' ? 'غائب' : 'Assenti', colors.danger)}
                  {casellaStat(conteggiGiorno.daSegnare, lang === 'ar' ? 'لم يُسجَّل' : 'Da segnare', colors.primary)}
                </View>

                {gruppiPerFascia.length > 0 && (
                  <View style={[styles.rigaFasce, { flexDirection: dir }]}>
                    {gruppiPerFascia.map((g) => {
                      const n = g.studenti.filter((p) => p.stato === 'Confermata').length;
                      const attiva = fasciaSelezionata === g.fascia;
                      return (
                        <TouchableOpacity accessibilityRole="button" key={g.fascia} style={[styles.casellaFascia, attiva && styles.casellaFasciaAttiva]} onPress={() => setFasciaSelezionata(g.fascia)}>
                          <Text style={[styles.casellaFasciaOrario, attiva && { color: colors.primaryText }]}>{numArabo(g.fascia.replace('-', ' – '), lang)}</Text>
                          <Text style={[styles.casellaFasciaSotto, attiva && { color: colors.primaryText }]}>
                            {numArabo(n, lang)} {lang === 'ar' ? 'محجوز' : n === 1 ? 'prenotato' : 'prenotati'}
                          </Text>
                        </TouchableOpacity>
                      );
                    })}
                  </View>
                )}
              </>
            )}

            <Text style={styles.infoFascia}>
              {(lang === 'ar' ? 'المناوب: ' : 'Di turno: ') +
                (insegnantiDiTurno.length ? insegnantiDiTurno.join(', ') : lang === 'ar' ? 'لا أحد' : 'nessuno') +
                (lang === 'ar'
                  ? ` · المقاعد ${numArabo(confermateFascia.length, lang)} من ${numArabo(configAula.posti, lang)} · ${numArabo(attesaFascia.length, lang)} بالانتظار`
                  : ` · posti ${confermateFascia.length} su ${configAula.posti} · ${attesaFascia.length} in attesa`)}
            </Text>

            {confermateFascia.length === 0 ? (
              <View style={styles.lista}>
                <Text style={[styles.testoInfo, { padding: 14 }]}>{t('aulaStudioNessunaPrenotazione', lang)}</Text>
              </View>
            ) : (
              <View style={styles.lista}>
                <View style={[styles.listaIntestazione, { flexDirection: dir }]}>
                  <Text style={[styles.listaIntestazioneTesto, styles.colonnaNumero]}>#</Text>
                  <Text style={[styles.listaIntestazioneTesto, { flex: 1 }]}>{lang === 'ar' ? 'الطالب' : 'Studente'}</Text>
                  <Text style={[styles.listaIntestazioneTesto, styles.colonnaPresenze]}>
                    {STATI_PRESENZA.map((s) => letteraPresenza(s)).join(' · ')}
                  </Text>
                </View>
                {confermateFascia.map((p, indice) => {
                  const pallini = palliniPerStudente[p.chiaveStudente] || 0;
                  const bloccatoFino = bloccoPerStudente[p.chiaveStudente];
                  const inAllarme = pallini >= 3 || !!bloccatoFino;
                  const daSegnare = p.statoPresenza === 'Non verificato';
                  return (
                    <View
                      key={p.id}
                      style={[styles.rigaLista, { flexDirection: dir }, daSegnare && styles.rigaDaSegnare, inAllarme && styles.rigaStudenteAllarme]}
                    >
                      <Text style={[styles.testoSecondario, styles.colonnaNumero]}>{numArabo(indice + 1, lang)}</Text>
                      <View style={{ flex: 1, minWidth: 0 }}>
                        <Text style={[styles.nomeStudente, inAllarme && { color: colors.danger }]} numberOfLines={1}>
                          {p.nome} {p.cognome}
                        </Text>
                        <Text style={[styles.sottoStudente, inAllarme && { color: colors.danger }]} numberOfLines={1}>
                          {numArabo(p.classe, lang)} · n. {numArabo(p.numero, lang)}
                          {p.prenotazioneManuale ? ` · ${t('aulaStudioAggiuntaManuale', lang)}` : ''}
                          {bloccatoFino ? ` · ${t('aulaStudioBloccoAttivoMessaggio', lang, numArabo(bloccatoFino, lang))}` : ''}
                        </Text>
                      </View>
                      <View style={[styles.zonaPallini, { flexDirection: dir }]}>
                        {pallini > 0 && (
                          <TouchableOpacity accessibilityRole="button" style={[styles.pallini, { flexDirection: dir }]} onPress={() => setStoricoPalliniStudente(p)}>
                            {Array.from({ length: Math.min(pallini, 5) }).map((_, i) => (
                              <View
                                key={i}
                                style={[styles.pallinoPiccolo, { backgroundColor: coloreConteggioPallini(pallini, colors), borderColor: pallini === 1 ? colors.border : coloreConteggioPallini(pallini, colors) }]}
                              />
                            ))}
                          </TouchableOpacity>
                        )}
                        <TouchableOpacity accessibilityRole="button" style={[styles.bottoneMini, !azioniConsentite && { opacity: 0.4 }]} onPress={() => setModalePallino(p)} disabled={!azioniConsentite}>
                          <Text style={styles.bottoneMiniText}>+</Text>
                        </TouchableOpacity>
                        {puoRimuoverePallini && pallini > 0 && (
                          <TouchableOpacity accessibilityRole="button" style={[styles.bottoneMini, !azioniConsentite && { opacity: 0.4 }]} onPress={() => setModaleRimuoviPallino(p)} disabled={!azioniConsentite}>
                            <Text style={[styles.bottoneMiniText, { color: colors.danger }]}>−</Text>
                          </TouchableOpacity>
                        )}
                      </View>
                      <View style={[styles.colonnaPresenze, { flexDirection: dir, gap: 4 }]}>
                        {STATI_PRESENZA.map((stato) => {
                          const attivo = p.statoPresenza === stato;
                          const tinta = tintaPresenza(stato);
                          return (
                            <TouchableOpacity accessibilityRole="button"
                              key={stato}
                              accessibilityLabel={etichettaPresenza(stato)}
                              style={[
                                styles.bottoneLettera,
                                { backgroundColor: attivo ? tinta : tinta + '1F', borderColor: attivo ? tinta : tinta + '66' },
                                !azioniConsentite && { opacity: 0.4 },
                              ]}
                              disabled={!azioniConsentite}
                              onPress={() => toccaPresenza(p, stato)}
                            >
                              <Text style={[styles.bottoneLetteraTesto, { color: attivo ? testoSuTinta(stato) : tinta }]}>{letteraPresenza(stato)}</Text>
                            </TouchableOpacity>
                          );
                        })}
                      </View>
                    </View>
                  );
                })}
              </View>
            )}
            {confermateFascia.length > 0 && <Text style={styles.legendaLettere}>{STATI_PRESENZA.map((s) => `${letteraPresenza(s)} = ${etichettaPresenza(s)}`).join(' · ')}</Text>}

            {attesaFascia.length > 0 && (
              <Text style={styles.infoAttesa}>
                {(lang === 'ar' ? 'قائمة الانتظار: ' : "In lista d'attesa: ") +
                  attesaFascia.map((p, i) => `${numArabo(i + 1, lang)}° ${p.nome} ${p.cognome} (${numArabo(p.classe, lang)})`).join(' · ')}
              </Text>
            )}

            <View style={[styles.rigaBottoniAlto, { flexDirection: dir }]}>
              {!restrizione && (
                <TouchableOpacity accessibilityRole="button" style={[styles.bottoneAzioneLarga, { flex: 1 }]} onPress={apriModaleAggiungi}>
                  <Text style={styles.bottoneAzioneLargaText}>{t('aulaStudioAggiungiManualmente', lang)}</Text>
                </TouchableOpacity>
              )}
              {confermateFascia.some((p) => p.statoPresenza === 'Non verificato') && (
                <TouchableOpacity accessibilityRole="button"
                  style={[styles.bottoneAzioneLarga, { flex: 1, borderColor: colors.success + '88' }, !azioniConsentite && { opacity: 0.4 }]}
                  disabled={!azioniConsentite}
                  onPress={() => setConfermaTuttiAperto(true)}
                >
                  <Text style={[styles.bottoneAzioneLargaText, { color: colors.success }]}>✓ {lang === 'ar' ? 'تسجيل الجميع حاضرين' : 'Segna tutti presenti'}</Text>
                </TouchableOpacity>
              )}
            </View>
          </>
        )}

        {/* ================= TURNI ================= */}
        {!restrizione && sezione === 'turni' && (
          <>
            <Text style={styles.titoloSezione}>
              {lang === 'ar' ? 'بانتظار التأكيد' : 'Da confermare'} ({numArabo(richiesteInAttesa.length, lang)})
            </Text>
            <View style={styles.lista}>
              {richiesteInAttesa.length === 0 ? (
                <Text style={[styles.testoInfo, { padding: 14 }]}>{lang === 'ar' ? 'لا توجد طلبات معلقة' : 'Nessuna richiesta in attesa.'}</Text>
              ) : (
                richiesteInAttesa.map((r, i) => (
                  <View key={r.id} style={[styles.rigaLista, { flexDirection: dir, flexWrap: 'wrap' }, i === 0 && { borderTopWidth: 0 }]}>
                    <View style={{ flex: 1, minWidth: 180 }}>
                      <Text style={styles.nomeStudente} numberOfLines={1}>
                        {r.insegnanteNome}
                      </Text>
                      <Text style={styles.sottoStudente}>
                        {nomeAulaStudio(aule.find((a) => a.id === r.aulaId), lang) || r.aulaNome} · {nomeGiornoBreve(r.data)} {giornoMese(r.data)} · {numArabo(r.fasce.join(', '), lang)}
                      </Text>
                    </View>
                    <View style={{ flexDirection: dir, gap: 6 }}>
                      <TouchableOpacity accessibilityRole="button"
                        style={[styles.bottonePiccolo, { backgroundColor: colors.success, borderColor: colors.success }]}
                        disabled={!!decisioneInCorso}
                        onPress={() => decidiTurno(r, 'confermata')}
                      >
                        <Text style={[styles.bottonePiccoloTesto, { color: testoSuColore }]}>{lang === 'ar' ? 'تأكيد' : 'Conferma'}</Text>
                      </TouchableOpacity>
                      <TouchableOpacity accessibilityRole="button" style={styles.bottonePiccolo} disabled={!!decisioneInCorso} onPress={() => decidiTurno(r, 'rifiutata')}>
                        <Text style={[styles.bottonePiccoloTesto, { color: colors.danger }]}>{lang === 'ar' ? 'رفض' : 'Rifiuta'}</Text>
                      </TouchableOpacity>
                    </View>
                  </View>
                ))
              )}
            </View>

            <Text style={styles.titoloSezione}>{lang === 'ar' ? 'مناوبات الأسبوع' : 'Turni della settimana'}</Text>
            {configAula.fasce.length === 0 || giorniSettimanaTurni.length === 0 ? (
              <View style={styles.lista}>
                <Text style={[styles.testoInfo, { padding: 14 }]}>{lang === 'ar' ? 'لا توجد حصص في هذا الأسبوع.' : 'Nessuna fascia oraria in questa settimana.'}</Text>
              </View>
            ) : (
              <View style={[styles.lista, { padding: 8 }]}>
                <View style={styles.griglia}>
                  <View style={[styles.rigaGriglia, { flexDirection: dir }]}>
                    <View style={styles.cellaOrario} />
                    {giorniSettimanaTurni.map((g) => (
                      <View key={g} style={styles.cellaIntestazione}>
                        <Text style={[styles.intestazioneGiorno, g === oggiIso() && { color: colors.accento }]}>{nomeGiornoBreve(g)}</Text>
                        <Text style={[styles.intestazioneData, g === oggiIso() && { color: colors.accento }]}>{giornoMese(g)}</Text>
                      </View>
                    ))}
                  </View>
                  {configAula.fasce.map((f) => {
                    const fasciaStr = `${f.inizio}-${f.fine}`;
                    return (
                      <View key={fasciaStr} style={[styles.rigaGriglia, { flexDirection: dir }]}>
                        <View style={styles.cellaOrario}>
                          <Text style={styles.testoOrario}>{numArabo(f.inizio, lang)}</Text>
                        </View>
                        {giorniSettimanaTurni.map((g) => {
                          const lista = turniCella(g, fasciaStr);
                          const confermati = lista.filter((r) => r.stato === 'confermata');
                          const inAttesa = lista.filter((r) => r.stato === 'in attesa');
                          const passata = fasciaGiaIniziata(g, f);
                          if (confermati.length > 0) {
                            return (
                              <View key={g} style={[styles.cella, { backgroundColor: colors.success + '26', borderColor: colors.success + '66' }]}>
                                <Text style={[styles.testoCella, { color: colors.success }]} numberOfLines={2}>
                                  {confermati.map((r) => cognomeBreve(r.insegnanteNome)).join(', ')}
                                </Text>
                              </View>
                            );
                          }
                          if (inAttesa.length > 0) {
                            return (
                              <View key={g} style={[styles.cella, { backgroundColor: colors.warning + '26', borderColor: colors.warning + '66' }]}>
                                <Text style={[styles.testoCella, { color: colors.warning }]} numberOfLines={2}>
                                  {inAttesa.map((r) => `${cognomeBreve(r.insegnanteNome)}?`).join(', ')}
                                </Text>
                              </View>
                            );
                          }
                          if (passata) {
                            return (
                              <View key={g} style={[styles.cella, styles.cellaPassata]}>
                                <Text style={[styles.testoCella, { color: colors.textMuted }]}>—</Text>
                              </View>
                            );
                          }
                          return (
                            <TouchableOpacity accessibilityRole="button" key={g} style={[styles.cella, styles.cellaLibera]} onPress={() => apriAssegnaCella(g, fasciaStr)}>
                              <Text style={[styles.testoCella, { color: colors.accento, fontSize: 16 }]}>+</Text>
                            </TouchableOpacity>
                          );
                        })}
                      </View>
                    );
                  })}
                </View>
              </View>
            )}
            <View style={[styles.rigaLegenda, { flexDirection: dir }]}>
              {(
                [
                  [colors.success, lang === 'ar' ? 'مؤكد' : 'Confermato'],
                  [colors.warning, lang === 'ar' ? 'بانتظار التأكيد' : 'Da confermare'],
                  [colors.primary, lang === 'ar' ? '+ تعيين معلم' : '+ Assegna un insegnante'],
                ] as const
              ).map(([c, testo]) => (
                <View key={testo} style={[styles.voceLegenda, { flexDirection: dir }]}>
                  <View style={[styles.quadratinoLegenda, { backgroundColor: c + '40', borderColor: c }]} />
                  <Text style={styles.legendaGriglia}>{testo}</Text>
                </View>
              ))}
            </View>
          </>
        )}

        {/* ================= STORICO ================= */}
        {!restrizione && sezione === 'storico' && (
          <>
            {!aulaId ? (
              <Text style={styles.testoInfo}>{lang === 'ar' ? 'لا توجد قاعة دراسة متاحة.' : 'Nessuna Aula Studio disponibile.'}</Text>
            ) : storicoPrenotazioni === null ? (
              <Text style={styles.testoInfo}>{lang === 'ar' ? 'تحميل...' : 'Caricamento...'}</Text>
            ) : (
              <>
                <Text style={styles.notaStorico}>
                  {lang === 'ar'
                    ? `العام الدراسي الحالي (منذ ${dataArabo(inizioAnnoScolastico, lang)})`
                    : `Anno scolastico in corso (dal ${inizioAnnoScolastico.substring(8, 10)}/${inizioAnnoScolastico.substring(5, 7)}/${inizioAnnoScolastico.substring(0, 4)}): a settembre si riparte da zero.`}
                </Text>

                <TextInput accessibilityLabel={lang === 'ar' ? '🔍 ابحث عن طالب: الاسم أو الصف' : '🔍 Cerca uno studente: nome, cognome o classe'}
                  style={[styles.input, { marginTop: 8, textAlign: isRTL ? 'right' : 'left' }]}
                  placeholder={lang === 'ar' ? '🔍 ابحث عن طالب: الاسم أو الصف' : '🔍 Cerca uno studente: nome, cognome o classe'}
                  placeholderTextColor={colors.placeholder}
                  value={ricercaStudente}
                  onChangeText={(v) => {
                    setRicercaStudente(v);
                    setStudenteStoricoChiave(null);
                  }}
                />
                {ricercaStudente.trim() !== '' && !studenteStorico && (
                  <View style={[styles.lista, { marginBottom: 6 }]}>
                    {risultatiRicerca.length === 0 ? (
                      <Text style={[styles.testoInfo, { padding: 14 }]}>{lang === 'ar' ? 'لا نتائج' : 'Nessuno studente trovato.'}</Text>
                    ) : (
                      risultatiRicerca.map((s, i) => (
                        <TouchableOpacity accessibilityRole="button"
                          key={s.chiave}
                          style={[styles.rigaLista, { flexDirection: dir }, i === 0 && { borderTopWidth: 0 }]}
                          onPress={() => setStudenteStoricoChiave(s.chiave)}
                        >
                          <Text style={[styles.nomeStudente, { flex: 1 }]} numberOfLines={1}>
                            {s.nome} {s.cognome}
                          </Text>
                          <Text style={[styles.testoSecondario, styles.colonnaClasse]}>{numArabo(s.classe, lang)}</Text>
                          <Text style={styles.rigaStoricoFreccia}>{frecciaAvanti}</Text>
                        </TouchableOpacity>
                      ))
                    )}
                  </View>
                )}
                {studenteStorico && (
                  <View style={styles.schedaStudente}>
                    <View style={{ flexDirection: dir, justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                      <Text style={[styles.nomeStudente, { flex: 1 }]}>
                        {studenteStorico.nome} {studenteStorico.cognome} · {numArabo(studenteStorico.classe, lang)} · n. {numArabo(studenteStorico.numero, lang)}
                      </Text>
                      <TouchableOpacity accessibilityRole="button" accessibilityLabel={lang === 'ar' ? 'إغلاق' : 'Chiudi'} onPress={() => setStudenteStoricoChiave(null)}>
                        <Text style={styles.linkTesto}>✕</Text>
                      </TouchableOpacity>
                    </View>
                    {(palliniPerStudente[studenteStorico.chiave] || bloccoPerStudente[studenteStorico.chiave]) && (
                      <Text style={[styles.sottoStudente, { color: colors.danger, marginTop: 2 }]}>
                        {(lang === 'ar' ? 'النقاط هذا الفصل: ' : 'Pallini questo semestre: ') + numArabo(palliniPerStudente[studenteStorico.chiave] || 0, lang)}
                        {bloccoPerStudente[studenteStorico.chiave]
                          ? ` · ${t('aulaStudioBloccoAttivoMessaggio', lang, numArabo(bloccoPerStudente[studenteStorico.chiave], lang))}`
                          : ''}
                      </Text>
                    )}
                    <View style={[styles.rigaStat, { flexDirection: dir, marginTop: 10 }]}>
                      {casellaStat(studenteStorico.prenotazioni.length, lang === 'ar' ? 'حجوزات' : 'Prenotate')}
                      {casellaStat(studenteStorico.presenti, lang === 'ar' ? 'حضور' : 'Presenze', colors.success)}
                      {casellaStat(studenteStorico.assenti, lang === 'ar' ? 'غياب' : 'Assenze', colors.danger)}
                      {casellaStat(studenteStorico.ritardi, lang === 'ar' ? 'تأخير' : 'Ritardi', colors.warning)}
                    </View>
                    <View style={styles.lista}>
                      {studenteStorico.prenotazioni.map((p, i) => {
                        const tinta = p.statoPresenza === 'Non verificato' ? colors.textMuted : tintaPresenza(p.statoPresenza);
                        return (
                          <View key={p.id} style={[styles.rigaLista, { flexDirection: dir, paddingVertical: 7 }, i === 0 && { borderTopWidth: 0 }]}>
                            <Text style={[styles.testoSecondario, { flex: 1 }]}>
                              {nomeGiornoBreve(p.data)} {giornoMese(p.data)} · {numArabo(p.fascia, lang)}
                            </Text>
                            <View style={[styles.etichettaStato, { backgroundColor: tinta + '1F', borderColor: tinta + '66' }]}>
                              <Text style={[styles.etichettaStatoTesto, { color: tinta }]}>{etichettaPresenza(p.statoPresenza)}</Text>
                            </View>
                          </View>
                        );
                      })}
                    </View>
                    <TouchableOpacity accessibilityRole="button" style={[styles.bottoneAzioneLarga, { marginTop: 10 }]} onPress={() => setStoricoPalliniStudente(studenteStorico.prenotazioni[0])}>
                      <Text style={styles.bottoneAzioneLargaText}>{lang === 'ar' ? 'النقاط والإجراءات' : 'Pallini e provvedimenti'}</Text>
                    </TouchableOpacity>
                  </View>
                )}

                <Text style={styles.titoloSezione}>{lang === 'ar' ? 'من يحجز ولا يأتي' : 'Chi prenota e non viene'}</Text>
                <View style={styles.lista}>
                  {classificaAssenze.length === 0 ? (
                    <Text style={[styles.testoInfo, { padding: 14 }]}>{lang === 'ar' ? 'لا غيابات حتى الآن.' : 'Nessuna assenza finora.'}</Text>
                  ) : (
                    <>
                      <View style={[styles.listaIntestazione, { flexDirection: dir }]}>
                        <Text style={[styles.listaIntestazioneTesto, styles.colonnaNumero]}>#</Text>
                        <Text style={[styles.listaIntestazioneTesto, { flex: 1 }]}>{lang === 'ar' ? 'الطالب' : 'Studente'}</Text>
                        <Text style={[styles.listaIntestazioneTesto, styles.colonnaClasse]}>{lang === 'ar' ? 'الصف' : 'Classe'}</Text>
                        <Text style={[styles.listaIntestazioneTesto, styles.colonnaNumeri]}>{lang === 'ar' ? 'غياب' : 'Assenze'}</Text>
                      </View>
                      {classificaAssenze.map((s, i) => (
                        <TouchableOpacity accessibilityRole="button"
                          key={s.chiave}
                          style={[styles.rigaLista, { flexDirection: dir }]}
                          onPress={() => {
                            setRicercaStudente(`${s.nome} ${s.cognome}`);
                            setStudenteStoricoChiave(s.chiave);
                          }}
                        >
                          <Text style={[styles.testoSecondario, styles.colonnaNumero]}>{numArabo(i + 1, lang)}</Text>
                          <Text style={[styles.nomeStudente, { flex: 1 }]} numberOfLines={1}>
                            {s.nome} {s.cognome}
                          </Text>
                          <Text style={[styles.testoSecondario, styles.colonnaClasse]}>{numArabo(s.classe, lang)}</Text>
                          <Text style={[styles.testoNumero, styles.colonnaNumeri, { color: colors.danger }]}>
                            {numArabo(s.assenti, lang)}
                            <Text style={styles.testoSecondario}> / {numArabo(s.prenotazioni.length, lang)}</Text>
                          </Text>
                        </TouchableOpacity>
                      ))}
                    </>
                  )}
                </View>

                <Text style={styles.titoloSezione}>{lang === 'ar' ? 'الأيام السابقة' : 'Giorni passati'}</Text>
                <View style={styles.lista}>
                  {giorniStorico.length === 0 ? (
                    <Text style={[styles.testoInfo, { padding: 14 }]}>{lang === 'ar' ? 'لا يوجد سجل بعد' : 'Nessun giorno registrato ancora.'}</Text>
                  ) : (
                    <>
                      <View style={[styles.listaIntestazione, { flexDirection: dir }]}>
                        <Text style={[styles.listaIntestazioneTesto, { flex: 1 }]}>{lang === 'ar' ? 'اليوم' : 'Giorno'}</Text>
                        <Text style={[styles.listaIntestazioneTesto, styles.colonnaNumeri]}>{lang === 'ar' ? 'محجوز' : 'Pren.'}</Text>
                        <Text style={[styles.listaIntestazioneTesto, styles.colonnaNumeri]}>{lang === 'ar' ? 'حاضر' : 'Pres.'}</Text>
                        <Text style={[styles.listaIntestazioneTesto, styles.colonnaNumeri]}>{lang === 'ar' ? 'غائب' : 'Ass.'}</Text>
                        <Text style={[styles.listaIntestazioneTesto, styles.colonnaFreccia]} />
                      </View>
                      {giorniStorico.map((g) => (
                        <TouchableOpacity accessibilityRole="button"
                          key={g.data}
                          style={[styles.rigaLista, { flexDirection: dir }]}
                          onPress={() => {
                            setDataSelezionata(g.data);
                            setSezione('oggi');
                          }}
                        >
                          <View style={{ flex: 1, minWidth: 0 }}>
                            <Text style={styles.nomeStudente}>
                              {nomeGiornoBreve(g.data)} {giornoMese(g.data)}
                            </Text>
                            {g.insegnanti.length > 0 && (
                              <Text style={styles.sottoStudente} numberOfLines={1}>
                                {(lang === 'ar' ? 'المناوب: ' : 'Di turno: ') + g.insegnanti.join(', ')}
                              </Text>
                            )}
                          </View>
                          <Text style={[styles.testoNumero, styles.colonnaNumeri]}>{numArabo(g.prenotati, lang)}</Text>
                          <Text style={[styles.testoNumero, styles.colonnaNumeri, { color: colors.success }]}>{numArabo(g.presenti, lang)}</Text>
                          <Text style={[styles.testoNumero, styles.colonnaNumeri, { color: colors.danger }]}>{numArabo(g.assenti, lang)}</Text>
                          <Text style={[styles.rigaStoricoFreccia, styles.colonnaFreccia]}>{frecciaAvanti}</Text>
                        </TouchableOpacity>
                      ))}
                    </>
                  )}
                </View>
              </>
            )}
          </>
        )}

        {/* Popup legenda (icona ⓘ) */}
        <Modal visible={legendaPopupAperto} transparent animationType="fade" onRequestClose={() => setLegendaPopupAperto(false)}>
          <TouchableOpacity style={styles.overlay} activeOpacity={1} onPress={() => setLegendaPopupAperto(false)}>
            <TouchableOpacity activeOpacity={1} style={styles.legendaPopupBox} onPress={() => {}}>
              <Text style={styles.modaleTitolo}>{lang === 'ar' ? 'مفتاح الألوان' : 'Legenda'}</Text>
              <View style={styles.legendaBox}>
                <View style={styles.legendaRiga}>
                  {STATI_PRESENZA.map((stato) => {
                    const c = coloreStatoPresenza(stato, colors);
                    return (
                      <View key={stato} style={styles.legendaVoce}>
                        <View style={[styles.legendaPallino, { backgroundColor: c.bg, borderColor: c.border || c.bg }]} />
                        <Text style={styles.legendaText}>{t(`aulaStudioPresenza${stato.replace(/\s/g, '')}`, lang)}</Text>
                      </View>
                    );
                  })}
                </View>
                <View style={styles.legendaRiga}>
                  <View style={styles.legendaVoce}>
                    <View style={[styles.legendaPallino, { backgroundColor: '#FFFFFF', borderColor: colors.border }]} />
                    <Text style={styles.legendaText}>{t('aulaStudioPallino1', lang)}</Text>
                  </View>
                  <View style={styles.legendaVoce}>
                    <View style={[styles.legendaPallino, { backgroundColor: colors.warning, borderColor: colors.warning }]} />
                    <Text style={styles.legendaText}>{t('aulaStudioPallino2', lang)}</Text>
                  </View>
                  <View style={styles.legendaVoce}>
                    <View style={[styles.legendaPallino, { backgroundColor: colors.danger, borderColor: colors.danger }]} />
                    <Text style={styles.legendaText}>{t('aulaStudioPallino3', lang)}</Text>
                  </View>
                </View>
              </View>
              <TouchableOpacity accessibilityRole="button" style={[styles.bottonePrimario, { alignSelf: 'flex-end', marginTop: 8 }]} onPress={() => setLegendaPopupAperto(false)}>
                <Text style={styles.bottonePrimarioText}>{t('fatto', lang) || 'Fatto'}</Text>
              </TouchableOpacity>
            </TouchableOpacity>
          </TouchableOpacity>
        </Modal>
      </View>

      {/* Modale: conferma "Segna tutti presenti" (solo chi non è ancora segnato, solo questa fascia) */}
      <Modal visible={confermaTuttiAperto} transparent animationType="fade" onRequestClose={() => setConfermaTuttiAperto(false)}>
        <View style={styles.overlay}>
          <View style={styles.modaleBox}>
            <Text style={styles.modaleTitolo}>{lang === 'ar' ? 'تسجيل الجميع حاضرين؟' : 'Segnare tutti presenti?'}</Text>
            <Text style={styles.testoInfo}>
              {lang === 'ar'
                ? `سيُسجَّل ${numArabo(confermateFascia.filter((p) => p.statoPresenza === 'Non verificato').length, lang)} طلاب حاضرين في الحصة ${numArabo(fasciaSelezionata || '', lang)}. يمكنك بعدها تصحيح الغائبين.`
                : `${confermateFascia.filter((p) => p.statoPresenza === 'Non verificato').length} studenti non ancora segnati della fascia ${fasciaSelezionata} diventano "Presente". Poi puoi correggere gli assenti.`}
            </Text>
            <View style={{ flexDirection: 'row', gap: 8, marginTop: 12 }}>
              <TouchableOpacity accessibilityRole="button" style={[styles.bottoneSecondario, { flex: 1 }]} onPress={() => setConfermaTuttiAperto(false)}>
                <Text style={styles.bottoneSecondarioText}>{t('annulla', lang) || 'Annulla'}</Text>
              </TouchableOpacity>
              <TouchableOpacity accessibilityRole="button" style={[styles.bottonePrimario, { flex: 1 }]} onPress={segnaTuttiPresenti}>
                <Text style={styles.bottonePrimarioText}>{lang === 'ar' ? 'تأكيد' : 'Conferma'}</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* Modale: aggiungi manualmente */}
      <Modal visible={modaleAggiungiAperto} transparent animationType="fade" onRequestClose={() => setModaleAggiungiAperto(false)}>
        <View style={styles.overlay}>
          <View style={styles.modaleBox}>
            <Text style={styles.modaleTitolo}>{t('aulaStudioAggiungiManualmente', lang)}</Text>
            <Text style={styles.etichettaModale}>{t('aulaStudioFasceOrarie', lang)}</Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: 10 }}>
              {configAula.fasce.map((f) => {
                const fasciaStr = `${f.inizio}-${f.fine}`;
                return (
                  <TouchableOpacity accessibilityRole="button"
                    key={fasciaStr}
                    style={[styles.chipPresenza, formFascia === fasciaStr && styles.chipPresenzaAttiva]}
                    onPress={() => setFormFascia(fasciaStr)}
                  >
                    <Text style={[styles.chipPresenzaText, formFascia === fasciaStr && styles.chipPresenzaTextAttiva]}>{numArabo(fasciaStr, lang)}</Text>
                  </TouchableOpacity>
                );
              })}
            </View>
            <TextInput accessibilityLabel={t('nome', lang) || 'Nome'} style={styles.input} placeholder={t('nome', lang) || 'Nome'} placeholderTextColor={colors.placeholder} value={formNome} onChangeText={setFormNome} />
            <TextInput accessibilityLabel={t('cognome', lang) || 'Cognome'} style={styles.input} placeholder={t('cognome', lang) || 'Cognome'} placeholderTextColor={colors.placeholder} value={formCognome} onChangeText={setFormCognome} />
            <View style={{ flexDirection: 'row' }}>
              <TextInput accessibilityLabel="3B" style={[styles.input, { flex: 1 }]} placeholder="3B" placeholderTextColor={colors.placeholder} value={formClasse} onChangeText={setFormClasse} autoCapitalize="characters" />
              <TextInput accessibilityLabel="12" style={[styles.input, { flex: 1, marginLeft: 8 }]} placeholder="12" placeholderTextColor={colors.placeholder} value={formNumero} onChangeText={setFormNumero} keyboardType="number-pad" />
            </View>
            <View style={styles.rigaBottoniModale}>
              <TouchableOpacity accessibilityRole="button" style={styles.bottoneSecondario} onPress={() => setModaleAggiungiAperto(false)}>
                <Text style={styles.bottoneSecondarioText}>{t('annulla', lang) || 'Annulla'}</Text>
              </TouchableOpacity>
              <TouchableOpacity accessibilityRole="button" style={styles.bottonePrimario} onPress={confermaAggiungiManuale}>
                <Text style={styles.bottonePrimarioText}>{t('salva', lang) || 'Salva'}</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* Modale: pallino con nota obbligatoria */}
      <Modal visible={!!modalePallino} transparent animationType="fade" onRequestClose={() => setModalePallino(null)}>
        <View style={styles.overlay}>
          <View style={styles.modaleBox}>
            <Text style={styles.modaleTitolo}>{t('aulaStudioNuovoPallino', lang)}</Text>
            {modalePallino && (
              <Text style={styles.testoInfo}>
                {modalePallino.nome} {modalePallino.cognome} ({modalePallino.classe}, n. {numArabo(modalePallino.numero, lang)})
              </Text>
            )}
            <TextInput accessibilityLabel={t('aulaStudioMotivoPlaceholder', lang)}
              style={[styles.input, { height: 90, textAlignVertical: 'top' }]}
              placeholder={t('aulaStudioMotivoPlaceholder', lang)}
              placeholderTextColor={colors.placeholder}
              value={motivoPallino}
              onChangeText={setMotivoPallino}
              multiline
            />
            <View style={styles.rigaBottoniModale}>
              <TouchableOpacity accessibilityRole="button"
                style={styles.bottoneSecondario}
                onPress={() => {
                  setModalePallino(null);
                  setMotivoPallino('');
                }}
              >
                <Text style={styles.bottoneSecondarioText}>{t('annulla', lang) || 'Annulla'}</Text>
              </TouchableOpacity>
              <TouchableOpacity accessibilityRole="button" style={[styles.bottonePrimario, { backgroundColor: colors.danger }]} onPress={confermaPallino}>
                <Text style={styles.bottonePrimarioText}>{t('aulaStudioAggiungiPallino', lang)}</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* Modale: conferma rimozione pallino (solo Preside/Vice Preside IPI) */}
      <Modal visible={!!modaleRimuoviPallino} transparent animationType="fade" onRequestClose={() => setModaleRimuoviPallino(null)}>
        <View style={styles.overlay}>
          <View style={styles.modaleBox}>
            <Text style={styles.modaleTitolo}>{lang === 'ar' ? 'إزالة نقطة' : 'Rimuovi pallino'}</Text>
            {modaleRimuoviPallino && (
              <Text style={styles.testoInfo}>
                {modaleRimuoviPallino.nome} {modaleRimuoviPallino.cognome} ({modaleRimuoviPallino.classe}, n. {numArabo(modaleRimuoviPallino.numero, lang)})
                {'\n'}
                {ultimaSanzionePerStudente[modaleRimuoviPallino.chiaveStudente]?.motivo
                  ? `${lang === 'ar' ? 'آخر سبب: ' : 'Ultimo motivo: '}${ultimaSanzionePerStudente[modaleRimuoviPallino.chiaveStudente].motivo}`
                  : ''}
              </Text>
            )}
            <View style={styles.rigaBottoniModale}>
              <TouchableOpacity accessibilityRole="button" style={styles.bottoneSecondario} onPress={() => setModaleRimuoviPallino(null)}>
                <Text style={styles.bottoneSecondarioText}>{t('annulla', lang) || 'Annulla'}</Text>
              </TouchableOpacity>
              <TouchableOpacity accessibilityRole="button" style={[styles.bottonePrimario, { backgroundColor: colors.danger }]} onPress={confermaRimozionePallino}>
                <Text style={styles.bottonePrimarioText}>{lang === 'ar' ? 'إزالة' : 'Rimuovi'}</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* Modale: storico pallini dello studente (sola lettura, aperto toccando la pallina) */}
      <Modal visible={!!storicoPalliniStudente} transparent animationType="fade" onRequestClose={() => setStoricoPalliniStudente(null)}>
        <View style={styles.overlay}>
          <View style={[styles.modaleBox, { maxHeight: '80%' }]}>
            {storicoPalliniStudente && (
              <>
                <Text style={styles.modaleTitolo}>
                  {storicoPalliniStudente.nome} {storicoPalliniStudente.cognome}
                </Text>
                <Text style={[styles.testoInfo, { marginBottom: 10 }]}>
                  {storicoPalliniStudente.classe}, n. {numArabo(storicoPalliniStudente.numero, lang)}
                </Text>
                <ScrollView>
                  {sanzioniStoricoStudente.length === 0 ? (
                    <Text style={styles.testoInfo}>{lang === 'ar' ? 'لا توجد نقاط' : 'Nessun pallino registrato.'}</Text>
                  ) : (
                    sanzioniStoricoStudente.map((s, idx) => (
                      <View key={s.id} style={styles.rigaStoricoPallino}>
                        <Text style={styles.rigaStoricoPallinoNumero}>{numArabo(idx + 1, lang)}°</Text>
                        <View style={{ flex: 1 }}>
                          <Text style={styles.rigaStoricoPallinoData}>{dataArabo(s.data, lang)}</Text>
                          <Text style={styles.rigaStoricoPallinoMotivo}>{s.motivo}</Text>
                          {!!s.creatoDaNome && (
                            <Text style={styles.rigaStoricoPallinoAutore}>
                              {lang === 'ar' ? `بواسطة: ${s.creatoDaNome}` : `Inserito da: ${s.creatoDaNome}`}
                            </Text>
                          )}
                        </View>
                      </View>
                    ))
                  )}
                  {bloccoAttivoStoricoStudente && (
                    <View style={styles.rigaStoricoBlocco}>
                      <Text style={styles.rigaStoricoBloccoTitolo}>
                        {lang === 'ar' ? `محظور حتى ${numArabo(bloccoAttivoStoricoStudente.bloccatoFino, lang)}` : `Bloccato fino al ${bloccoAttivoStoricoStudente.bloccatoFino}`}
                      </Text>
                      {!!bloccoAttivoStoricoStudente.motivo && (
                        <Text style={styles.rigaStoricoPallinoMotivo}>{bloccoAttivoStoricoStudente.motivo}</Text>
                      )}
                      {!!bloccoAttivoStoricoStudente.creatoDaNome && (
                        <Text style={styles.rigaStoricoPallinoAutore}>
                          {lang === 'ar' ? `بواسطة: ${bloccoAttivoStoricoStudente.creatoDaNome}` : `Inserito da: ${bloccoAttivoStoricoStudente.creatoDaNome}`}
                        </Text>
                      )}
                    </View>
                  )}
                </ScrollView>

                {/* Punto 5: cambiare/annullare il provvedimento anche dopo averlo già preso. */}
                {azioniConsentite && (
                  <View style={styles.rigaProvvedimento}>
                    {bloccoAttivoStoricoStudente ? (
                      <TouchableOpacity accessibilityRole="button"
                        style={[styles.bottoneProvvedimento, { backgroundColor: colors.success }, sbloccoInCorso && { opacity: 0.6 }]}
                        onPress={sbloccaStoricoStudente}
                        disabled={sbloccoInCorso}
                      >
                        <Text style={styles.bottoneProvvedimentoText}>{lang === 'ar' ? 'إلغاء الحظر' : 'Sblocca'}</Text>
                      </TouchableOpacity>
                    ) : null}
                    {sanzioniStoricoStudente.length >= 3 && (
                      <TouchableOpacity accessibilityRole="button"
                        style={[styles.bottoneProvvedimento, { backgroundColor: colors.moveBtn }]}
                        onPress={() => {
                          if (!storicoPalliniStudente) return;
                          setStudenteAzione(storicoPalliniStudente);
                          setStoricoPalliniStudente(null);
                        }}
                      >
                        <Text style={styles.bottoneProvvedimentoText}>
                          {bloccoAttivoStoricoStudente
                            ? (lang === 'ar' ? 'تغيير الإجراء' : 'Cambia provvedimento')
                            : (lang === 'ar' ? 'تطبيق إجراء' : 'Applica provvedimento')}
                        </Text>
                      </TouchableOpacity>
                    )}
                  </View>
                )}
              </>
            )}
            <TouchableOpacity accessibilityRole="button" style={{ marginTop: 10, alignItems: 'center' }} onPress={() => setStoricoPalliniStudente(null)}>
              <Text style={styles.bottoneSecondarioText}>{t('fatto', lang) || 'Fatto'}</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* Modale: azioni al 3° pallino nel semestre */}
      <Modal visible={!!studenteAzione} transparent animationType="fade" onRequestClose={() => setStudenteAzione(null)}>
        <View style={styles.overlay}>
          <View style={styles.modaleBox}>
            <Text style={styles.modaleTitolo}>{t('aulaStudioTerzoPallinoTitolo', lang)}</Text>
            {studenteAzione && (
              <Text style={styles.testoInfo}>
                {studenteAzione.nome} {studenteAzione.cognome} ({studenteAzione.classe}, n. {numArabo(studenteAzione.numero, lang)})
              </Text>
            )}
            <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 12, marginBottom: 4 }}>
              <Text style={{ color: colors.textSub, marginRight: 8 }}>{t('aulaStudioGiorniLavorativi', lang)}</Text>
              <TextInput
                style={[styles.input, { width: 60, textAlign: 'center' }]}
                value={giorniBlocco}
                onChangeText={setGiorniBlocco}
                keyboardType="number-pad"
              />
            </View>
            <TouchableOpacity accessibilityRole="button" style={[styles.bottoneAzioneTerza, { backgroundColor: colors.danger }]} onPress={() => eseguiAzioneTerzoPallino(AZIONI_TERZO_PALLINO.BLOCCA)}>
              <Text style={styles.bottonePrimarioText}>{t('aulaStudioAzioneBlocca', lang)}</Text>
            </TouchableOpacity>
            {studenteAzione && !prenotazioneGiaFinita(studenteAzione) && (
              <TouchableOpacity accessibilityRole="button" style={[styles.bottoneAzioneTerza, { backgroundColor: colors.warning }]} onPress={() => eseguiAzioneTerzoPallino(AZIONI_TERZO_PALLINO.RIFIUTA)}>
                <Text style={[styles.bottonePrimarioText, { color: colors.warningText }]}>{t('aulaStudioAzioneRifiuta', lang)}</Text>
              </TouchableOpacity>
            )}
            <TouchableOpacity accessibilityRole="button" style={[styles.bottoneAzioneTerza, { backgroundColor: colors.moveBtn }]} onPress={() => eseguiAzioneTerzoPallino(AZIONI_TERZO_PALLINO.ALTRA_POSSIBILITA)}>
              <Text style={[styles.bottonePrimarioText, { color: colors.textMain }]}>{t('aulaStudioAzioneAltraPossibilita', lang)}</Text>
            </TouchableOpacity>
            <TouchableOpacity accessibilityRole="button" style={{ marginTop: 10, alignItems: 'center' }} onPress={() => setStudenteAzione(null)}>
              <Text style={styles.bottoneSecondarioText}>{t('annulla', lang) || 'Annulla'}</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* Modale: coda approvazione richieste turno insegnanti + assegnazione diretta */}
      <Modal
        visible={turniPopupAperto}
        transparent
        animationType="fade"
        onRequestClose={() => {
          setAssegnaAperto(false);
          setTurniPopupAperto(false);
        }}
      >
        <View style={styles.overlay}>
          <View style={[styles.modaleBox, { maxHeight: '80%' }]}>
            <Text style={styles.modaleTitolo}>
              {assegnaAperto ? (lang === 'ar' ? 'تعيين مناوبة' : 'Assegna un turno') : lang === 'ar' ? 'طلبات المناوبة' : 'Richieste di turno'}
            </Text>

            {!assegnaAperto && (
              <TouchableOpacity accessibilityRole="button" style={[styles.bottonePrimario, { marginBottom: 10 }]} onPress={apriAssegna}>
                <Text style={styles.bottonePrimarioText}>+ {lang === 'ar' ? 'تعيين مناوبة' : 'Assegna un turno'}</Text>
              </TouchableOpacity>
            )}

            {assegnaAperto ? (
              <ScrollView>
                <Text style={[styles.testoInfo, { marginBottom: 10 }]}>
                  {lang === 'ar'
                    ? 'عيّن مناوبة مساعدة مباشرة لمعلم، دون انتظار طلب منه — سيتلقى إشعارًا بذلك.'
                    : "Assegna direttamente un turno di assistenza a un insegnante, senza aspettare una sua richiesta — riceverà una notifica."}
                </Text>

                <Text style={styles.etichettaAssegna}>{lang === 'ar' ? 'المعلم' : 'Insegnante'}</Text>
                <TouchableOpacity accessibilityRole="button"
                  style={styles.dropdownTrigger}
                  onPress={() => {
                    setAssegnaInsegnanteRicerca('');
                    setAssegnaInsegnanteDropdownAperto(true);
                  }}
                >
                  <Text style={styles.dropdownTriggerText} numberOfLines={1}>
                    {(insegnantiAulaStudio || []).find((i) => i.uid === assegnaInsegnanteUid)?.nome ||
                      (lang === 'ar' ? 'اختر معلمًا' : 'Scegli un insegnante')}
                  </Text>
                  <Text style={styles.casellaSceltaIcona}>▼</Text>
                </TouchableOpacity>
                <Modal
                  visible={assegnaInsegnanteDropdownAperto}
                  animationType="fade"
                  transparent
                  onRequestClose={() => setAssegnaInsegnanteDropdownAperto(false)}
                >
                  <TouchableOpacity style={styles.overlay} activeOpacity={1} onPress={() => setAssegnaInsegnanteDropdownAperto(false)}>
                    <TouchableOpacity activeOpacity={1} style={styles.dropdownRicercaBox} onPress={() => {}}>
                      <TextInput accessibilityLabel={lang === 'ar' ? 'بحث عن معلم...' : 'Cerca insegnante...'}
                        style={styles.input}
                        placeholder={lang === 'ar' ? 'بحث عن معلم...' : 'Cerca insegnante...'}
                        placeholderTextColor={colors.placeholder}
                        value={assegnaInsegnanteRicerca}
                        onChangeText={setAssegnaInsegnanteRicerca}
                        autoFocus
                      />
                      <ScrollView style={{ maxHeight: 260 }}>
                        {insegnantiFiltrati.length === 0 ? (
                          <Text style={styles.testoInfo}>{lang === 'ar' ? 'لا نتائج' : 'Nessun insegnante trovato.'}</Text>
                        ) : (
                          insegnantiFiltrati.map((ins) => (
                            <TouchableOpacity accessibilityRole="button"
                              key={ins.uid}
                              style={[styles.dropdownOption, assegnaInsegnanteUid === ins.uid && styles.dropdownOptionActive]}
                              onPress={() => {
                                setAssegnaInsegnanteUid(ins.uid);
                                setAssegnaInsegnanteDropdownAperto(false);
                              }}
                            >
                              <Text style={[styles.dropdownOptionText, assegnaInsegnanteUid === ins.uid && styles.dropdownOptionTextActive]}>
                                {ins.nome}
                              </Text>
                            </TouchableOpacity>
                          ))
                        )}
                      </ScrollView>
                    </TouchableOpacity>
                  </TouchableOpacity>
                </Modal>

                <Text style={styles.etichettaAssegna}>{lang === 'ar' ? 'اليوم' : 'Giorno'}</Text>
                <TouchableOpacity accessibilityRole="button" style={styles.casellaGiorno} onPress={() => setAssegnaGiornoPopupAperto(true)}>
                  <Text style={styles.casellaGiornoText}>{numArabo(assegnaData, lang)}</Text>
                  <Text style={styles.casellaSceltaIcona}>📅</Text>
                </TouchableOpacity>
                <AulaStudioCalendarioPopup
                  visible={assegnaGiornoPopupAperto}
                  onClose={() => setAssegnaGiornoPopupAperto(false)}
                  dataSelezionata={assegnaData}
                  onSeleziona={(d) => setAssegnaData(d)}
                  colors={colors}
                  lang={lang}
                  titolo={t('aulaStudioScegliGiorno', lang)}
                />

                <Text style={styles.etichettaAssegna}>{lang === 'ar' ? 'الحصص' : 'Fasce'}</Text>
                <View style={styles.rigaFasceSelettore}>
                  {(configAula?.fasce || []).map((f) => {
                    const fasciaStr = `${f.inizio}-${f.fine}`;
                    const attiva = assegnaFasceScelte.includes(fasciaStr);
                    return (
                      <TouchableOpacity accessibilityRole="button"
                        key={fasciaStr}
                        style={[styles.chipFasciaSelettore, attiva && styles.chipFasciaSelettoreAttiva]}
                        onPress={() => toggleAssegnaFascia(fasciaStr)}
                      >
                        <Text style={[styles.chipFasciaSelettoreText, attiva && styles.chipFasciaSelettoreTextAttiva]}>{numArabo(fasciaStr, lang)}</Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>

                <View style={{ flexDirection: 'row', gap: 8, marginTop: 12 }}>
                  <TouchableOpacity accessibilityRole="button"
                    style={[styles.bottoneSecondario, { flex: 1 }]}
                    onPress={() => {
                      setAssegnaAperto(false);
                      setTurniPopupAperto(false);
                    }}
                  >
                    <Text style={styles.bottoneSecondarioText}>{t('annulla', lang)}</Text>
                  </TouchableOpacity>
                  <TouchableOpacity accessibilityRole="button"
                    style={[styles.bottonePrimario, { flex: 1 }, assegnaInCorso && { opacity: 0.6 }]}
                    onPress={confermaAssegnaTurno}
                    disabled={assegnaInCorso}
                  >
                    <Text style={styles.bottonePrimarioText}>{lang === 'ar' ? 'تعيين' : 'Assegna'}</Text>
                  </TouchableOpacity>
                </View>
              </ScrollView>
            ) : (
              <ScrollView>
                {richiesteInAttesa.length === 0 ? (
                  <Text style={styles.testoInfo}>{lang === 'ar' ? 'لا توجد طلبات معلقة' : 'Nessuna richiesta in attesa.'}</Text>
                ) : (
                  richiesteInAttesa.map((r) => (
                    <View key={r.id} style={styles.rigaRichiestaTurno}>
                      <Text style={styles.rigaRichiestaTurnoTesto}>
                        {r.insegnanteNome} — {nomeAulaStudio(aule.find((a) => a.id === r.aulaId), lang) || r.aulaNome}
                        {'\n'}
                        {dataArabo(r.data, lang)} — {numArabo(r.fasce.join(', '), lang)}
                      </Text>
                      <View style={{ flexDirection: 'row', gap: 8, marginTop: 6 }}>
                        <TouchableOpacity accessibilityRole="button" style={[styles.bottonePrimario, { backgroundColor: colors.danger, flex: 1 }]} onPress={() => decidiTurno(r, 'rifiutata')}>
                          <Text style={styles.bottonePrimarioText}>{lang === 'ar' ? 'رفض' : 'Rifiuta'}</Text>
                        </TouchableOpacity>
                        <TouchableOpacity accessibilityRole="button" style={[styles.bottonePrimario, { backgroundColor: colors.success, flex: 1 }]} onPress={() => decidiTurno(r, 'confermata')}>
                          <Text style={styles.bottonePrimarioText}>{lang === 'ar' ? 'تأكيد' : 'Conferma'}</Text>
                        </TouchableOpacity>
                      </View>
                    </View>
                  ))
                )}
              </ScrollView>
            )}

            <TouchableOpacity accessibilityRole="button"
              style={{ marginTop: 10, alignItems: 'center' }}
              onPress={() => {
                setAssegnaAperto(false);
                setTurniPopupAperto(false);
              }}
            >
              <Text style={styles.bottoneSecondarioText}>{t('fatto', lang) || 'Fatto'}</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </ScrollView>
  );
}

const getStyles = (colors: Record<string, string>, isRTL: boolean) =>
  StyleSheet.create({
    container: { flex: 1, backgroundColor: colors.bg },
    contenutoWrap: { maxWidth: 868, width: '100%', alignSelf: 'center' },
    rigaTitolo: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16 },
    titolo: { fontSize: 22, fontWeight: '700', color: colors.textMain },
    iconaTonda: { width: 32, height: 32, borderRadius: 16, backgroundColor: colors.surfaceAlt, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: colors.border },
    iconaTondaText: { fontSize: 15, color: colors.textMain },
    badgeContatore: { position: 'absolute', top: -4, right: -4, backgroundColor: colors.danger, borderRadius: 9, minWidth: 18, height: 18, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 3 },
    badgeContatoreText: { color: '#FFFFFF', fontSize: 12, fontWeight: '700' },
    bannerRestrizione: { backgroundColor: colors.surfaceAlt, borderRadius: 10, borderWidth: 1, borderColor: colors.primary, padding: 12, marginBottom: 14 },
    bannerRestrizioneText: { color: colors.textMain, fontWeight: '700', fontSize: 13 },
    bannerRestrizioneSub: { color: colors.warning, fontSize: 12, marginTop: 4, fontWeight: '600' },
    selettoreCard: {
      backgroundColor: colors.surface,
      borderRadius: 14,
      borderWidth: 1,
      borderColor: colors.border,
      padding: 14,
      marginBottom: 14,
    },
    selettoreEtichetta: {
      color: colors.textSub,
      fontWeight: '700',
      fontSize: 12,
      textTransform: 'uppercase',
      letterSpacing: 0.4,
      marginBottom: 8,
      textAlign: isRTL ? 'right' : 'left',
    },
    rigaAule: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 12 },
    chipAula: { paddingVertical: 10, paddingHorizontal: 14, borderRadius: 10, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surfaceAlt },
    chipAulaAttiva: { backgroundColor: colors.primary, borderColor: colors.primary },
    chipAulaText: { color: colors.textMain, fontWeight: '600' },
    chipAulaTextAttiva: { color: colors.primaryText },
    rigaGiornoScelta: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 12, flexWrap: 'wrap' },
    casellaGiorno: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      backgroundColor: colors.surfaceAlt,
      borderWidth: 2,
      borderColor: colors.primary,
      borderRadius: 10,
      paddingVertical: 10,
      paddingHorizontal: 12,
      minWidth: 150,
    },
    casellaGiornoText: { color: colors.textMain, fontSize: 14, fontWeight: '700' },
    casellaSceltaIcona: { color: colors.textMuted, fontSize: 13, marginLeft: 6 },
    bottoneOggi: { paddingVertical: 10, paddingHorizontal: 12, borderRadius: 8, backgroundColor: colors.surfaceAlt },
    bottoneOggiText: { color: colors.textMain, fontWeight: '600', fontSize: 12 },
    rigaFasceSelettore: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: 12 },
    chipFasciaSelettore: { paddingVertical: 8, paddingHorizontal: 12, borderRadius: 8, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface },
    chipFasciaSelettoreAttiva: { backgroundColor: colors.primary, borderColor: colors.primary },
    chipFasciaSelettoreText: { color: colors.textMain, fontSize: 12, fontWeight: '600' },
    chipFasciaSelettoreTextAttiva: { color: colors.primaryText },
    rigaBottoniAlto: { flexDirection: 'row', gap: 8, marginBottom: 14 },
    bottoneEsporta: { flex: 1, backgroundColor: colors.surfaceAlt, borderRadius: 10, paddingVertical: 10, alignItems: 'center', borderWidth: 1, borderColor: colors.border },
    bottoneEsportaText: { color: colors.textMain, fontWeight: '600' },
    bottoneAggiungi: { flex: 1, backgroundColor: colors.primary, borderRadius: 10, paddingVertical: 10, alignItems: 'center' },
    bottoneAggiungiText: { color: colors.primaryText, fontWeight: '700', fontSize: 13 },
    testoInfo: { color: colors.textMuted, fontSize: 13 },
    etichettaModale: { color: colors.textSub, fontWeight: '600', fontSize: 12, marginBottom: 6 },
    legendaPopupBox: { backgroundColor: colors.surface, borderRadius: 16, padding: 18, width: '100%', maxWidth: 380 },
    legendaBox: { marginTop: 10, gap: 10 },
    legendaRiga: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
    legendaVoce: { flexDirection: 'row', alignItems: 'center', gap: 5 },
    legendaPallino: { width: 12, height: 12, borderRadius: 6, borderWidth: 1 },
    legendaText: { color: colors.textMuted, fontSize: 12 },
    tableScrollWrap: { marginBottom: 20 },
    tableCard: {
      backgroundColor: colors.surface,
      borderRadius: 12,
      borderWidth: 1,
      borderColor: colors.border,
      overflow: 'hidden',
    },
    tableHeaderRow: {
      flexDirection: 'row',
      backgroundColor: colors.surfaceAlt,
      borderBottomWidth: 1,
      borderColor: colors.border,
      paddingVertical: 10,
      paddingHorizontal: 8,
    },
    tableHeaderCell: { color: colors.textMuted, fontWeight: '700', fontSize: 12, paddingHorizontal: 4, textAlign: isRTL ? 'right' : 'left' },
    tableRow: {
      flexDirection: 'row',
      alignItems: 'center',
      paddingVertical: 8,
      paddingHorizontal: 8,
      borderBottomWidth: 1,
      borderColor: colors.border,
    },
    tableRowAlt: { backgroundColor: colors.surfaceAlt },
    tableCell: { color: colors.textMain, fontSize: 12, paddingHorizontal: 4, textAlign: isRTL ? 'right' : 'left' },
    tableSubBadge: { color: colors.textMuted, fontSize: 12, paddingHorizontal: 4, marginTop: 1, textAlign: isRTL ? 'right' : 'left' },
    pallinoTondo: { width: 16, height: 16, borderRadius: 8, borderWidth: 1 },
    tendinaPresenza: {
      flex: 1,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      borderRadius: 8,
      borderWidth: 1,
      paddingVertical: 6,
      paddingHorizontal: 8,
    },
    tendinaPresenzaText: { fontSize: 12, fontWeight: '700', flex: 1, textAlign: isRTL ? 'right' : 'left' },
    tendinaPresenzaFreccia: { fontSize: 9, marginLeft: isRTL ? 0 : 4, marginRight: isRTL ? 4 : 0 },
    chipPresenza: { paddingVertical: 5, paddingHorizontal: 9, borderRadius: 8, borderWidth: 1, borderColor: colors.border, marginRight: 6, marginBottom: 4 },
    chipPresenzaAttiva: { backgroundColor: colors.primary, borderColor: colors.primary },
    chipPresenzaText: { color: colors.textMuted, fontSize: 12, fontWeight: '600' },
    chipPresenzaTextAttiva: { color: colors.primaryText },
    bottonePallino: { paddingVertical: 6, paddingHorizontal: 8 },
    bottonePallinoText: { fontSize: 16, color: colors.textMuted },
    overlay: { flex: 1, backgroundColor: colors.overlay, alignItems: 'center', justifyContent: 'center', padding: 20 },
    dropdownPresenzaBox: { backgroundColor: colors.surface, borderRadius: 14, padding: 10, width: '100%', maxWidth: 300, gap: 8 },
    opzionePresenza: { borderRadius: 10, borderWidth: 1, paddingVertical: 12, alignItems: 'center' },
    opzionePresenzaText: { fontWeight: '700', fontSize: 14 },
    modaleBox: { backgroundColor: colors.surface, borderRadius: 16, padding: 20, width: '100%', maxWidth: 420 },
    modaleTitolo: { fontWeight: '700', fontSize: 16, color: colors.textMain, marginBottom: 12 },
    input: { borderWidth: 1, borderColor: colors.border, borderRadius: 10, paddingHorizontal: 12, paddingVertical: 10, color: colors.textMain, backgroundColor: colors.surfaceAlt, marginBottom: 10 },
    rigaBottoniModale: { flexDirection: 'row', justifyContent: 'flex-end', gap: 10, marginTop: 6 },
    bottoneSecondario: { paddingVertical: 10, paddingHorizontal: 14 },
    bottoneSecondarioText: { color: colors.textMuted, fontWeight: '600' },
    bottonePrimario: { backgroundColor: colors.primary, borderRadius: 10, paddingVertical: 10, paddingHorizontal: 16 },
    bottonePrimarioText: { color: colors.primaryText, fontWeight: '700', textAlign: 'center' },
    bottoneAzioneTerza: { borderRadius: 10, paddingVertical: 12, alignItems: 'center', marginTop: 8 },
    rigaRichiestaTurno: { borderWidth: 1, borderColor: colors.border, borderRadius: 10, padding: 10, marginBottom: 8, backgroundColor: colors.surfaceAlt },
    rigaRichiestaTurnoTesto: { color: colors.textMain, fontSize: 12, fontWeight: '600' },
    etichettaAssegna: { color: colors.textSub, fontWeight: '600', fontSize: 12, marginBottom: 6, marginTop: 10 },
    dropdownTrigger: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      backgroundColor: colors.surfaceAlt,
      borderWidth: 2,
      borderColor: colors.primary,
      borderRadius: 10,
      paddingVertical: 10,
      paddingHorizontal: 12,
    },
    // Spazio verso l'icona "▼": in RTL il mirroring nativo la sposta a sinistra del
    // testo, quindi il padding va sul lato opposto rispetto a LTR.
    dropdownTriggerText: { color: colors.textMain, fontSize: 14, fontWeight: '700', flex: 1, paddingRight: isRTL ? 0 : 8, paddingLeft: isRTL ? 8 : 0 },
    dropdownRicercaBox: {
      backgroundColor: colors.bg,
      borderRadius: 16,
      borderWidth: 1,
      borderColor: colors.border,
      padding: 14,
      maxWidth: 360,
      width: '100%',
      alignSelf: 'center',
    },
    dropdownOption: { paddingVertical: 10, paddingHorizontal: 8, borderRadius: 8 },
    dropdownOptionActive: { backgroundColor: colors.primary },
    dropdownOptionText: { color: colors.textMain, fontSize: 14, fontWeight: '600' },
    dropdownOptionTextActive: { color: colors.primaryText },
    rigaStorico: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingVertical: 10,
      borderBottomWidth: 1,
      borderColor: colors.border,
    },
    rigaStoricoTesto: { color: colors.textMain, fontSize: 13, fontWeight: '600' },
    rigaStoricoFreccia: { color: colors.accento, fontSize: 14, fontWeight: '700' },
    rigaStoricoPallino: { flexDirection: 'row', alignItems: 'flex-start', gap: 10, paddingVertical: 8, borderBottomWidth: 1, borderColor: colors.border },
    rigaStoricoPallinoNumero: { color: colors.textMuted, fontWeight: '700', fontSize: 12, width: 24 },
    rigaStoricoPallinoData: { color: colors.textMain, fontSize: 12, fontWeight: '700' },
    rigaStoricoPallinoMotivo: { color: colors.textMuted, fontSize: 12, marginTop: 2 },
    rigaStoricoPallinoAutore: { color: colors.textMuted, fontSize: 12, fontStyle: 'italic', marginTop: 2 },
    rigaStoricoBlocco: { backgroundColor: colors.surfaceAlt, borderRadius: 10, borderWidth: 1, borderColor: colors.danger, padding: 10, marginTop: 10 },
    rigaStoricoBloccoTitolo: { color: colors.danger, fontWeight: '700', fontSize: 12 },
    rigaProvvedimento: { flexDirection: 'row', gap: 8, marginTop: 12, flexWrap: 'wrap' },
    bottoneProvvedimento: { flex: 1, borderRadius: 10, paddingVertical: 10, alignItems: 'center', minWidth: 120 },
    bottoneProvvedimentoText: { color: '#FFFFFF', fontWeight: '700', fontSize: 12 },
    // ---- Nuova pagina (Oggi · Turni · Storico) ----
    rigaSezioni: { flexDirection: 'row', gap: 6, marginBottom: 10 },
    chipSezione: { flex: 1, flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 6, paddingVertical: 10, borderRadius: 10, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface },
    chipSezioneAttiva: { backgroundColor: colors.primary, borderColor: colors.primary },
    chipSezioneText: { color: colors.textMain, fontWeight: '700', fontSize: 14 },
    chipSezioneTextAttiva: { color: colors.primaryText },
    badgeSezione: { backgroundColor: colors.warning, borderRadius: 9, minWidth: 18, height: 18, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4 },
    badgeSezioneText: { color: colors.warningText, fontSize: 12, fontWeight: '700' },
    bannerRichieste: { backgroundColor: colors.warning, borderRadius: 10, paddingVertical: 9, paddingHorizontal: 12, marginBottom: 10 },
    bannerRichiesteText: { color: colors.warningText, fontWeight: '700', fontSize: 13 },
    rigaGiorno: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 8 },
    linkTesto: { color: colors.accento, fontWeight: '700', fontSize: 13 },
    rigaRiepilogo: { flexDirection: 'row', gap: 6, marginBottom: 10 },
    casellaRiepilogo: { flex: 1, alignItems: 'center', paddingVertical: 8, borderRadius: 10, backgroundColor: colors.surfaceAlt },
    numeroRiepilogo: { color: colors.textMain, fontSize: 18, fontWeight: '700' },
    etichettaRiepilogo: { color: colors.textSub, fontSize: 12, marginTop: 1 },
    infoFascia: { color: colors.textSub, fontSize: 12, marginBottom: 8 },
    elencoStudenti: { borderTopWidth: 1, borderColor: colors.border, marginBottom: 8 },
    rigaStudente: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6, paddingVertical: 8, paddingHorizontal: 4, borderBottomWidth: 1, borderColor: colors.border },
    rigaStudenteAllarme: { backgroundColor: colors.danger + '1A' },
    rigaStudenteInfo: { flexGrow: 1, flexBasis: 260, flexDirection: 'row', alignItems: 'center', gap: 6 },
    nomeStudente: { color: colors.textMain, fontSize: 14, fontWeight: '700' },
    sottoStudente: { color: colors.textSub, fontSize: 12 },
    zonaPallini: { flexDirection: 'row', alignItems: 'center', gap: 4, justifyContent: 'center' },
    pallinoPiccolo: { width: 10, height: 10, borderRadius: 6, borderWidth: 1 },
    bottoneMini: { width: 26, height: 26, borderRadius: 6, borderWidth: 1, borderColor: colors.border, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surface },
    bottoneMiniText: { color: colors.textMain, fontSize: 15, fontWeight: '700' },
    rigaPresenze: { flexGrow: 1, flexBasis: 300, flexDirection: 'row', gap: 4 },
    bottonePresenza: { flex: 1, alignItems: 'center', paddingVertical: 9, borderRadius: 8, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface },
    bottonePresenzaText: { color: colors.textMain, fontSize: 12, fontWeight: '600' },
    infoAttesa: { color: colors.textSub, fontSize: 12, marginBottom: 10 },
    bottoneAzioneLarga: { borderRadius: 10, minHeight: 40, justifyContent: 'center', paddingVertical: 9, alignItems: 'center', borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface },
    bottoneAzioneLargaText: { color: colors.textMain, fontWeight: '700', fontSize: 13 },
    titoloSezione: { color: colors.textMain, fontSize: 15, fontWeight: '700', marginTop: 14, marginBottom: 8, textAlign: isRTL ? 'right' : 'left' },
    navSettimana: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 14, marginBottom: 10 },
    freccia: { width: 34, height: 34, borderRadius: 17, backgroundColor: colors.surfaceAlt, alignItems: 'center', justifyContent: 'center' },
    frecciaText: { fontSize: 18, color: colors.textMain },
    testoSettimana: { color: colors.textMain, fontWeight: '700', fontSize: 14 },
    griglia: { gap: 4 },
    rigaGriglia: { flexDirection: 'row', gap: 4, alignItems: 'stretch' },
    cellaOrario: { width: 42, justifyContent: 'center' },
    testoOrario: { color: colors.textSub, fontSize: 12, fontWeight: '600' },
    cellaIntestazione: { flex: 1, alignItems: 'center' },
    intestazioneGiorno: { color: colors.textSub, fontSize: 12, fontWeight: '700' },
    intestazioneData: { color: colors.textSub, fontSize: 12 },
    cella: { flex: 1, minHeight: 42, borderRadius: 8, borderWidth: 1, borderColor: 'transparent', alignItems: 'center', justifyContent: 'center', paddingHorizontal: 2 },
    cellaConfermata: { backgroundColor: colors.success },
    cellaInAttesa: { backgroundColor: colors.warning },
    cellaPassata: { backgroundColor: colors.surface, opacity: 0.45 },
    cellaLibera: { borderWidth: 1, borderStyle: 'dashed', borderColor: colors.primary, backgroundColor: colors.surface },
    testoCella: { fontSize: 12, fontWeight: '700', textAlign: 'center' },
    legendaGriglia: { color: colors.textSub, fontSize: 12, marginTop: 8 },
    notaStorico: { color: colors.textSub, fontSize: 12, marginBottom: 4 },
    // ---- Stile proporzionato (barra sezioni, filtri, riepilogo, fasce, liste) ----
    segmento: { gap: 4, padding: 4, borderRadius: 12, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface, marginBottom: 12 },
    segmentoVoce: { flex: 1, height: 38, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, borderRadius: 9 },
    segmentoVoceAttiva: { backgroundColor: colors.primary },
    segmentoTesto: { color: colors.textSub, fontWeight: '700', fontSize: 14 },
    segmentoTestoAttivo: { color: colors.primaryText },
    rigaFiltri: { flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 8, marginBottom: 12 },
    gruppoFiltri: { flexWrap: 'wrap', alignItems: 'center', gap: 6 },
    chip: { height: 38, paddingHorizontal: 14, borderRadius: 9, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center' },
    chipAttivo: { backgroundColor: colors.primary, borderColor: colors.primary },
    chipGiorno: { borderColor: colors.primary },
    chipFreccia: { width: 38, height: 38, borderRadius: 9, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center' },
    chipTesto: { color: colors.textMain, fontWeight: '600', fontSize: 13 },
    chipTestoAttivo: { color: colors.primaryText, fontWeight: '700' },
    rigaStat: { gap: 8, marginBottom: 12 },
    casellaStat: { flex: 1, minWidth: 0, paddingVertical: 10, paddingHorizontal: 10, borderRadius: 10, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface },
    casellaStatNumero: { color: colors.textMain, fontSize: 20, fontWeight: '700', textAlign: isRTL ? 'right' : 'left' },
    casellaStatEtichetta: { color: colors.textMuted, fontSize: 12, marginTop: 1, textAlign: isRTL ? 'right' : 'left' },
    rigaFasce: { flexWrap: 'wrap', gap: 8, marginBottom: 10 },
    casellaFascia: { flexGrow: 1, flexBasis: 100, alignItems: 'center', paddingVertical: 8, borderRadius: 10, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface },
    casellaFasciaAttiva: { backgroundColor: colors.primary, borderColor: colors.primary },
    casellaFasciaOrario: { color: colors.textMain, fontSize: 14, fontWeight: '700' },
    casellaFasciaSotto: { color: colors.textMuted, fontSize: 12, marginTop: 1 },
    lista: { borderWidth: 1, borderColor: colors.border, borderRadius: 12, overflow: 'hidden', backgroundColor: colors.surface, marginBottom: 6 },
    listaIntestazione: { alignItems: 'center', gap: 8, paddingVertical: 7, paddingHorizontal: 12, backgroundColor: colors.surfaceAlt },
    listaIntestazioneTesto: { color: colors.textMuted, fontSize: 12, fontWeight: '700', textAlign: isRTL ? 'right' : 'left' },
    rigaLista: { alignItems: 'center', gap: 8, paddingVertical: 8, paddingHorizontal: 12, borderTopWidth: 1, borderColor: colors.border },
    rigaDaSegnare: { backgroundColor: colors.primary + '14' },
    colonnaNumero: { width: 20, textAlign: 'center' },
    colonnaClasse: { width: 52, textAlign: 'center' },
    colonnaNumeri: { width: 50, textAlign: 'center' },
    colonnaFreccia: { width: 12, textAlign: 'center' },
    colonnaPresenze: { width: 132, textAlign: 'center' },
    testoSecondario: { color: colors.textMuted, fontSize: 12 },
    testoNumero: { color: colors.textMain, fontSize: 14, fontWeight: '700' },
    pallini: { alignItems: 'center', gap: 2, paddingHorizontal: 2 },
    bottoneLettera: { width: 30, height: 30, borderRadius: 7, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
    bottoneLetteraTesto: { fontSize: 13, fontWeight: '700' },
    legendaLettere: { color: colors.textMuted, fontSize: 12, marginBottom: 10, textAlign: isRTL ? 'right' : 'left' },
    bottonePiccolo: { height: 34, paddingHorizontal: 14, borderRadius: 8, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center' },
    bottonePiccoloTesto: { color: colors.textMain, fontWeight: '700', fontSize: 13 },
    rigaLegenda: { flexWrap: 'wrap', gap: 14, marginTop: 8 },
    voceLegenda: { alignItems: 'center', gap: 6 },
    quadratinoLegenda: { width: 12, height: 12, borderRadius: 3, borderWidth: 1 },
    etichettaStato: { paddingHorizontal: 9, paddingVertical: 3, borderRadius: 6, borderWidth: 1 },
    etichettaStatoTesto: { fontSize: 12, fontWeight: '700' },
    schedaStudente: { borderWidth: 1, borderColor: colors.border, borderRadius: 12, padding: 12, marginTop: 8, backgroundColor: colors.surface },
    rigaDataStudente: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 5, borderBottomWidth: 1, borderColor: colors.border },
  });
