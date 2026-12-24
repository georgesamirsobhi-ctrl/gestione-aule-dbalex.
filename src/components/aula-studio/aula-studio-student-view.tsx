// ============================================================================
// AULA STUDIO — Vista Studente: due caselle (giorno con calendario popup,
// limitato ai prossimi giorni lavorativi prenotabili; fascia oraria con
// popup a scelta multipla), precompilate sul giorno/fascia più vicini
// disponibili. Dati studente presi dal profilo (mai più richiesti
// manualmente dopo il wizard di primo accesso). "Le mie prenotazioni".
// ============================================================================
import { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';

import AulaStudioCalendarioPopup from './aula-studio-calendario-popup';
import { TIPI_REGISTRO_AULA_STUDIO } from './aula-studio-constants';
import {
  avvisaPromossiAulaStudio,
  cancellaPrenotazioneAulaStudio,
  contaPalliniSemestre,
  creaPrenotazioneAulaStudio,
  ottieniBloccoAttivo,
  posizioneListaAttesa,
  trovaConflittoStessaFascia,
  useAulaStudioAule,
  useAulaStudioConfig,
  useAulaStudioMiePrenotazioni,
  useAulaStudioPrenotazioniAttive,
  useAulaStudioPrenotazioniGiorno,
} from './aula-studio-data';
import {
  AULA_STUDIO_CONFIG_DEFAULT,
  calcolaChiaveStudente,
  calcolaSemestreCorrente,
  fasciaGiaIniziata,
  fasciaTerminata,
  formattaDataIso,
  isEntroLimiteAnticipo,
  isGiornoLavorativo,
  nomeAulaStudio,
  NOMI_GIORNI_BREVI,
  oggiIso,
  parseDataIso,
  parseFasciaStringa,
} from './aula-studio-utils';
import { AulaStudioSharedProps, BloccoAulaStudio, PrenotazioneAulaStudio } from './aula-studio-types';
import { numArabo, dataArabo } from '../../utils/numeri-arabo';

function generaGiorniPrenotabili(anticipoGiorni: number, ferieExtra: any[]): string[] {
  const risultato: string[] = [];
  let cursore = parseDataIso(oggiIso());
  for (let i = 0; i <= anticipoGiorni + 7 && risultato.length <= anticipoGiorni; i++) {
    const dataStr = formattaDataIso(cursore);
    if (isEntroLimiteAnticipo(dataStr, anticipoGiorni) && isGiornoLavorativo(dataStr, ferieExtra)) {
      risultato.push(dataStr);
    }
    cursore = new Date(cursore.getFullYear(), cursore.getMonth(), cursore.getDate() + 1);
  }
  return risultato;
}

export default function AulaStudioStudentView(props: AulaStudioSharedProps) {
  const { db, user, lang, isRTL, colors, t, mostraAlert, registraAttivita, profiloAulaStudio } = props;
  const styles = useMemo(() => getStyles(colors, isRTL), [colors, isRTL]);

  const { configPerAula } = useAulaStudioConfig(db);
  const { aule } = useAulaStudioAule(db);
  const { prenotazioniAttive } = useAulaStudioPrenotazioniAttive(db);

  // Lo studente può prenotare solo nelle aule del proprio tipo scuola (Medie/IPI), secondo il profilo.
  const auleConsentite = useMemo(
    () => (profiloAulaStudio ? aule.filter((a) => a.tipoScuola === profiloAulaStudio.tipoScuola) : []),
    [aule, profiloAulaStudio]
  );

  // Il responsabile può sospendere le nuove prenotazioni separatamente per Medie e per IPI (Impostazioni Aula Studio):
  // in tal caso il modulo di prenotazione è sostituito da un messaggio, ma "Le mie prenotazioni" resta sempre disponibile.
  const prenotazioniSospese =
    !!profiloAulaStudio && !(profiloAulaStudio.tipoScuola === 'medie' ? prenotazioniAttive.medie : prenotazioniAttive.ipi);

  const [aulaId, setAulaId] = useState<string>('');
  const configAula = configPerAula[aulaId] || AULA_STUDIO_CONFIG_DEFAULT;

  // Sceglie automaticamente la prima aula consentita (per il tipo scuola dello studente) appena disponibile.
  useEffect(() => {
    if (auleConsentite.length === 0) return;
    if (!aulaId || !auleConsentite.some((a) => a.id === aulaId)) {
      setAulaId(auleConsentite[0].id);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [auleConsentite]);

  const giorniPrenotabili = useMemo(
    () => generaGiorniPrenotabili(configAula.anticipoGiorni, configAula.ferieExtra),
    [configAula]
  );

  const [dataSelezionata, setDataSelezionata] = useState<string | null>(null);
  const [giornoPopupAperto, setGiornoPopupAperto] = useState(false);

  // Precompila automaticamente sul primo giorno prenotabile disponibile.
  useEffect(() => {
    if (giorniPrenotabili.length === 0) {
      setDataSelezionata(null);
      return;
    }
    if (!dataSelezionata || !giorniPrenotabili.includes(dataSelezionata)) {
      setDataSelezionata(giorniPrenotabili[0]);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [giorniPrenotabili.join(','), aulaId]);

  const { prenotazioni: prenotazioniGiorno } = useAulaStudioPrenotazioniGiorno(db, aulaId, dataSelezionata);
  const { miePrenotazioni } = useAulaStudioMiePrenotazioni(db, user?.uid || null);

  const [fasceSelezionate, setFasceSelezionate] = useState<string[]>([]);
  const [inviando, setInviando] = useState(false);

  const contaPostiFascia = (fasciaStr: string) => {
    const confermati = prenotazioniGiorno.filter((p) => p.fascia === fasciaStr && p.stato === 'Confermata').length;
    const inAttesa = prenotazioniGiorno.filter((p) => p.fascia === fasciaStr && p.stato === 'In attesa').length;
    return { liberi: Math.max(0, configAula.posti - confermati), inAttesa };
  };

  // Precompila automaticamente sulla prima fascia ancora disponibile per il giorno selezionato.
  useEffect(() => {
    if (!dataSelezionata || configAula.fasce.length === 0) return;
    setFasceSelezionate((prev) => {
      // Restano scelte solo le fasce che esistono in questa aula e non sono già iniziate.
      const valide = prev.filter((f) => configAula.fasce.some((cf) => `${cf.inizio}-${cf.fine}` === f && !fasciaGiaIniziata(dataSelezionata, cf)));
      if (valide.length > 0) return valide;
      const primaDisponibile = configAula.fasce.find((f) => !fasciaGiaIniziata(dataSelezionata, f));
      return primaDisponibile ? [`${primaDisponibile.inizio}-${primaDisponibile.fine}`] : [];
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dataSelezionata, aulaId, configAula.fasce.map((f) => `${f.inizio}-${f.fine}`).join(',')]);

  const chiaveStudente = profiloAulaStudio
    ? calcolaChiaveStudente(profiloAulaStudio.classe, profiloAulaStudio.numeroRegistro)
    : null;
  const [statoSanzioni, setStatoSanzioni] = useState<{ pallini: number; blocco: BloccoAulaStudio | null } | null>(null);

  useEffect(() => {
    let annullato = false;
    if (!chiaveStudente) {
      setStatoSanzioni(null);
      return;
    }
    (async () => {
      const semestre = calcolaSemestreCorrente(oggiIso(), configAula.semestre1Inizio, configAula.semestre2Inizio);
      const [pallini, blocco] = await Promise.all([
        contaPalliniSemestre(db, chiaveStudente, semestre),
        ottieniBloccoAttivo(db, chiaveStudente, oggiIso()),
      ]);
      if (!annullato) setStatoSanzioni({ pallini, blocco });
    })();
    return () => {
      annullato = true;
    };
  }, [chiaveStudente, db, configAula.semestre1Inizio, configAula.semestre2Inizio]);

  const toggleFascia = (fasciaStr: string) => {
    setFasceSelezionate((prev) => (prev.includes(fasciaStr) ? prev.filter((f) => f !== fasciaStr) : [...prev, fasciaStr]));
  };

  const inviaPrenotazione = async () => {
    if (!profiloAulaStudio || !dataSelezionata) return;
    if (fasceSelezionate.length === 0) {
      mostraAlert(t('attenzione', lang), t('aulaStudioSelezionaAlmenoUnaFascia', lang));
      return;
    }
    // Controllo finale: niente orari già iniziati o non più presenti nella configurazione dell'aula.
    const fasceAncoraValide = fasceSelezionate.filter((f) =>
      configAula.fasce.some((cf) => `${cf.inizio}-${cf.fine}` === f && !fasciaGiaIniziata(dataSelezionata, cf))
    );
    if (fasceAncoraValide.length !== fasceSelezionate.length) {
      setFasceSelezionate(fasceAncoraValide);
      mostraAlert(
        t('attenzione', lang),
        lang === 'ar'
          ? 'بعض الحصص بدأت بالفعل وتمت إزالتها. تحقق واضغط احجز مرة أخرى.'
          : 'Alcuni orari sono già iniziati e sono stati tolti. Controlla e premi di nuovo Prenota.'
      );
      return;
    }
    const chiave = calcolaChiaveStudente(profiloAulaStudio.classe, profiloAulaStudio.numeroRegistro);
    if (statoSanzioni?.blocco) {
      mostraAlert(t('attenzione', lang), t('aulaStudioBloccoAttivoMessaggio', lang, statoSanzioni.blocco.bloccatoFino));
      return;
    }

    setInviando(true);
    try {
      const conflitto = await trovaConflittoStessaFascia(db, chiave, dataSelezionata, fasceSelezionate);
      if (conflitto) {
        mostraAlert(t('attenzione', lang), t('aulaStudioConflittoAltraAula', lang, conflitto));
        setInviando(false);
        return;
      }

      const datiStudente = {
        nome: profiloAulaStudio.nomeStudente,
        cognome: profiloAulaStudio.cognomeStudente,
        numero: profiloAulaStudio.numeroRegistro,
        classe: profiloAulaStudio.classe,
        chiaveStudente: chiave,
        utenteUid: user?.uid || null,
        utenteEmail: user?.email || null,
      };

      const aula = auleConsentite.find((a) => a.id === aulaId);
      if (!aula) {
        setInviando(false);
        return;
      }
      let almenoUnaConfermata = false;
      let almenoUnaAttesa = false;
      for (const fasciaStr of fasceSelezionate) {
        const risultato = await creaPrenotazioneAulaStudio(db, aulaId, aula.nome, dataSelezionata, fasciaStr, datiStudente, configAula.posti);
        if (risultato.stato === 'Confermata') almenoUnaConfermata = true;
        else almenoUnaAttesa = true;
      }

      await registraAttivita(
        TIPI_REGISTRO_AULA_STUDIO.PRENOTAZIONE,
        `${aula.nome} il ${dataSelezionata} fasce ${fasceSelezionate.join(', ')} — ${profiloAulaStudio.nomeStudente} ${profiloAulaStudio.cognomeStudente} (${profiloAulaStudio.classe}, n. ${profiloAulaStudio.numeroRegistro})`
      );

      const messaggio =
        almenoUnaConfermata && almenoUnaAttesa
          ? t('aulaStudioPrenotazioneParzialeAttesa', lang)
          : almenoUnaAttesa
          ? t('aulaStudioPrenotazioneInAttesa', lang)
          : t('aulaStudioPrenotazioneConfermata', lang);
      mostraAlert(t('successo', lang), messaggio);
    } catch (e: any) {
      mostraAlert(t('errore', lang), e?.message || t('aulaStudioErroreGenerico', lang));
    } finally {
      setInviando(false);
    }
  };

  const annullaPrenotazione = async (p: PrenotazioneAulaStudio) => {
    const fascia = { inizio: p.fascia.split('-')[0], fine: p.fascia.split('-')[1] };
    if (fasciaGiaIniziata(p.data, fascia)) {
      mostraAlert(t('attenzione', lang), t('aulaStudioFasciaGiaIniziata', lang));
      return;
    }
    try {
      const promosso = await cancellaPrenotazioneAulaStudio(db, p.id);
      await registraAttivita(
        TIPI_REGISTRO_AULA_STUDIO.CANCELLAZIONE,
        `${p.aulaNome} il ${p.data} fascia ${p.fascia} — ${p.nome} ${p.cognome} (${p.classe}, n. ${p.numero})`
      );
      if (promosso) {
        await registraAttivita(
          TIPI_REGISTRO_AULA_STUDIO.PROMOZIONE_WAITLIST,
          `${promosso.aulaNome} il ${promosso.data} fascia ${promosso.fascia} — ${promosso.nome} ${promosso.cognome} promosso/a da lista d'attesa`
        );
        await avvisaPromossiAulaStudio(db, [promosso]);
      }
    } catch (e: any) {
      mostraAlert(t('errore', lang), e?.message || t('aulaStudioErroreGenerico', lang));
    }
  };

  // ---- Dati per la pagina (tutto in una schermata) ----
  const nomeGiornoBreve = (iso: string) => {
    const d = parseDataIso(iso);
    return (NOMI_GIORNI_BREVI[lang] || NOMI_GIORNI_BREVI.it)[(d.getDay() + 6) % 7];
  };
  const giornoMese = (iso: string) => numArabo(`${iso.substring(8, 10)}/${iso.substring(5, 7)}`, lang);
  const giorniVeloci = giorniPrenotabili.slice(0, 4);
  const dataFuoriVeloci = !!dataSelezionata && !giorniVeloci.includes(dataSelezionata);

  // Le mie prenotazioni: solo quelle non ancora finite (le vecchie non servono allo studente).
  const prenotazioniVisibili = miePrenotazioni.filter((p) => {
    const f = parseFasciaStringa(p.fascia);
    return f ? !fasciaTerminata(p.data, f) : true;
  });
  const prossima = prenotazioniVisibili.find((p) => p.stato === 'Confermata');

  // Posizione in lista d'attesa ("sei il 2°") per le prenotazioni in attesa.
  const [posizioni, setPosizioni] = useState<Record<string, number>>({});
  const chiaviAttesa = prenotazioniVisibili
    .filter((p) => p.stato !== 'Confermata')
    .map((p) => p.id)
    .join(',');
  // Ricalcolo ogni minuto: la posizione cambia quando chi è davanti si ritira o viene promosso.
  const [aggiornaPosizioni, setAggiornaPosizioni] = useState(0);
  useEffect(() => {
    if (!chiaviAttesa) return;
    const id = setInterval(() => setAggiornaPosizioni((x) => x + 1), 60000);
    return () => clearInterval(id);
  }, [chiaviAttesa]);
  useEffect(() => {
    let annullato = false;
    const inAttesa = prenotazioniVisibili.filter((p) => p.stato !== 'Confermata');
    Promise.all(inAttesa.map(async (p) => [p.id, await posizioneListaAttesa(db, p).catch(() => null)] as const)).then((righe) => {
      if (annullato) return;
      const mappa: Record<string, number> = {};
      righe.forEach(([id, pos]) => {
        if (pos) mappa[id] = pos;
      });
      setPosizioni(mappa);
    });
    return () => {
      annullato = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chiaviAttesa, db, aggiornaPosizioni]);

  const testoPulsantePrenota = () => {
    if (!dataSelezionata || fasceSelezionate.length === 0) return t('aulaStudioPrenota', lang);
    const orari = fasceSelezionate.map((f) => f.split('-')[0]).sort().join(', ');
    return lang === 'ar'
      ? `احجز ${nomeGiornoBreve(dataSelezionata)} ${giornoMese(dataSelezionata)} · ${numArabo(orari, lang)}`
      : `Prenota ${nomeGiornoBreve(dataSelezionata)} ${giornoMese(dataSelezionata)} · ${orari}`;
  };

  const pallini = statoSanzioni?.pallini || 0;
  const aulaCorrente = auleConsentite.find((a) => a.id === aulaId);

  return (
    <ScrollView style={styles.container} contentContainerStyle={{ padding: 16 }}>
      <View style={styles.formWrap}>
        <View style={styles.rigaTitolo}>
          <Text style={[styles.titolo, { marginBottom: 0, flex: 1 }]}>
            {aulaCorrente ? nomeAulaStudio(aulaCorrente, lang) : t('aulaStudioTitoloSezione', lang)}
          </Text>
          {!!statoSanzioni && (
            <Text style={[styles.testoPallini, pallini > 0 && { color: colors.danger }]}>
              {lang === 'ar' ? `النقاط: ${numArabo(pallini, lang)} من ${numArabo(3, lang)}` : `Pallini: ${pallini} su 3`}
            </Text>
          )}
        </View>

        {auleConsentite.length > 1 && (
          <View style={[styles.rigaAule, { marginBottom: 14 }]}>
            {auleConsentite.map((a) => (
              <TouchableOpacity accessibilityRole="button" key={a.id} style={[styles.chipAula, aulaId === a.id && styles.chipAulaAttiva]} onPress={() => setAulaId(a.id)}>
                <Text style={[styles.chipAulaText, aulaId === a.id && styles.chipAulaTextAttiva]}>{nomeAulaStudio(a, lang)}</Text>
              </TouchableOpacity>
            ))}
          </View>
        )}

        {prossima && (
          <View style={styles.bannerProssima}>
            <Text style={styles.bannerProssimaEtichetta}>✓ {lang === 'ar' ? 'حجزك القادم' : 'La tua prossima prenotazione'}</Text>
            <Text style={styles.bannerProssimaTesto}>
              {dataArabo(prossima.data, lang)} · {numArabo(prossima.fascia, lang)}
            </Text>
          </View>
        )}

        {statoSanzioni && statoSanzioni.blocco && (
          <View style={styles.bannerBloccato}>
            <Text style={styles.bannerBloccatoText}>{t('aulaStudioBloccoAttivoMessaggio', lang, numArabo(statoSanzioni.blocco.bloccatoFino, lang))}</Text>
          </View>
        )}

        {prenotazioniSospese ? (
          <View style={styles.bannerSospeso}>
            <Text style={styles.bannerSospesoTitolo}>{t('aulaStudioPrenotazioniSospeseTitolo', lang)}</Text>
            <Text style={styles.bannerSospesoTesto}>{t('aulaStudioPrenotazioniSospeseTesto', lang)}</Text>
          </View>
        ) : auleConsentite.length === 0 ? (
          <Text style={styles.testoInfo}>
            {lang === 'ar' ? 'لا توجد قاعة دراسة متاحة لنوع مدرستك بعد.' : 'Nessuna Aula Studio disponibile ancora per il tuo tipo di scuola.'}
          </Text>
        ) : giorniPrenotabili.length === 0 ? (
          <Text style={styles.testoInfo}>{t('aulaStudioNessunGiornoDisponibile', lang)}</Text>
        ) : (
          <View>
            <Text style={styles.passo}>{lang === 'ar' ? '١. اختر اليوم' : '1. Scegli il giorno'}</Text>
            <View style={styles.rigaGiorni}>
              {giorniVeloci.map((g) => {
                const attivo = dataSelezionata === g;
                return (
                  <TouchableOpacity accessibilityRole="button" key={g} style={[styles.chipGiorno, attivo && styles.chipGiornoAttivo]} onPress={() => setDataSelezionata(g)}>
                    <Text style={[styles.chipGiornoNome, attivo && styles.chipGiornoTestoAttivo]}>{nomeGiornoBreve(g)}</Text>
                    <Text style={[styles.chipGiornoNumero, attivo && styles.chipGiornoTestoAttivo]}>{numArabo(parseInt(g.substring(8, 10), 10), lang)}</Text>
                  </TouchableOpacity>
                );
              })}
              <TouchableOpacity accessibilityRole="button"
                style={[styles.chipGiorno, styles.chipAltraData, dataFuoriVeloci && styles.chipGiornoAttivo]}
                onPress={() => setGiornoPopupAperto(true)}
              >
                {dataFuoriVeloci && dataSelezionata ? (
                  <>
                    <Text style={[styles.chipGiornoNome, styles.chipGiornoTestoAttivo]}>{nomeGiornoBreve(dataSelezionata)}</Text>
                    <Text style={[styles.chipGiornoNumero, styles.chipGiornoTestoAttivo]}>{giornoMese(dataSelezionata)}</Text>
                  </>
                ) : (
                  <>
                    <Text style={styles.chipGiornoNumero}>📅</Text>
                    <Text style={styles.chipGiornoNome}>{lang === 'ar' ? 'تاريخ آخر' : 'Altra data'}</Text>
                  </>
                )}
              </TouchableOpacity>
            </View>

            <AulaStudioCalendarioPopup
              visible={giornoPopupAperto}
              onClose={() => setGiornoPopupAperto(false)}
              dataSelezionata={dataSelezionata}
              onSeleziona={(d) => setDataSelezionata(d)}
              giorniAttivi={giorniPrenotabili}
              colors={colors}
              lang={lang}
              titolo={t('aulaStudioScegliGiorno', lang)}
            />

            <Text style={styles.passo}>
              {lang === 'ar' ? '٢. اختر الوقت' : "2. Scegli l'orario"}
              <Text style={styles.passoNota}>{lang === 'ar' ? ' (يمكن أكثر من واحد)' : ' (anche più di uno)'}</Text>
            </Text>
            <View style={styles.listaFasce}>
              {configAula.fasce.map((f, idx) => {
                const fasciaStr = `${f.inizio}-${f.fine}`;
                const { liberi, inAttesa } = contaPostiFascia(fasciaStr);
                const passata = !!dataSelezionata && fasciaGiaIniziata(dataSelezionata, f);
                const selezionata = fasceSelezionate.includes(fasciaStr);
                const piena = liberi <= 0;
                return (
                  <TouchableOpacity accessibilityRole="button"
                    key={fasciaStr}
                    disabled={passata}
                    style={[styles.rigaFascia, idx === configAula.fasce.length - 1 && { borderBottomWidth: 0 }, selezionata && styles.rigaFasciaAttiva]}
                    onPress={() => toggleFascia(fasciaStr)}
                  >
                    <View style={[styles.casella, selezionata && styles.casellaAttiva, passata && { opacity: 0.4 }]}>
                      {selezionata && <Text style={styles.casellaSpunta}>✓</Text>}
                    </View>
                    <Text style={[styles.rigaFasciaOrario, passata && { color: colors.textMuted }]}>{numArabo(fasciaStr, lang)}</Text>
                    <Text
                      style={[
                        styles.rigaFasciaPosti,
                        passata ? { color: colors.textMuted } : piena ? { color: colors.warning } : { color: colors.success },
                      ]}
                    >
                      {passata
                        ? t('aulaStudioFasciaGiaIniziata', lang)
                        : piena
                        ? lang === 'ar'
                          ? `ممتلئ · ${numArabo(inAttesa, lang)} في الانتظار`
                          : `Pieno · ${inAttesa} in attesa`
                        : t('aulaStudioPostiLiberi', lang, numArabo(liberi, lang))}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            <TouchableOpacity accessibilityRole="button"
              style={[styles.bottonePrimario, (inviando || !!statoSanzioni?.blocco || !dataSelezionata || fasceSelezionate.length === 0) && { opacity: 0.6 }]}
              onPress={inviaPrenotazione}
              disabled={inviando || !!statoSanzioni?.blocco || !dataSelezionata}
            >
              {inviando ? <ActivityIndicator color={colors.primaryText} /> : <Text style={styles.bottonePrimarioText}>{testoPulsantePrenota()}</Text>}
            </TouchableOpacity>
          </View>
        )}

        <Text style={[styles.passo, { marginTop: 26 }]}>{t('aulaStudioSchedaMiePrenotazioni', lang)}</Text>
        {prenotazioniVisibili.length === 0 ? (
          <Text style={styles.testoInfo}>{t('aulaStudioNessunaPrenotazione', lang)}</Text>
        ) : (
          prenotazioniVisibili.map((p) => {
            const fascia = { inizio: p.fascia.split('-')[0], fine: p.fascia.split('-')[1] };
            const puoCancellare = !fasciaGiaIniziata(p.data, fascia);
            const confermata = p.stato === 'Confermata';
            // Ancora in lista d'attesa quando la fascia è già iniziata: il posto non si è liberato.
            const postoNonOttenuto = !confermata && !puoCancellare;
            const pos = posizioni[p.id];
            return (
              <View key={p.id} style={styles.cardPrenotazione}>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.cardPrenotazioneAula, postoNonOttenuto && { color: colors.textMuted }]}>
                    {nomeGiornoBreve(p.data)} {giornoMese(p.data)} · {numArabo(p.fascia, lang)}
                  </Text>
                  {auleConsentite.length > 1 && (
                    <Text style={styles.cardPrenotazioneDettaglio}>{nomeAulaStudio(aule.find((a) => a.id === p.aulaId), lang) || p.aulaNome}</Text>
                  )}
                  <View style={[styles.badgeStato, { backgroundColor: confermata ? colors.success : postoNonOttenuto ? colors.surfaceAlt : colors.warning }]}>
                    <Text style={[styles.badgeStatoText, { color: confermata ? '#fff' : postoNonOttenuto ? colors.textMuted : colors.warningText }]}>
                      {confermata
                        ? t('aulaStudioStatoConfermata', lang)
                        : postoNonOttenuto
                        ? lang === 'ar'
                          ? 'لم يتوفر مقعد'
                          : 'Posto non ottenuto'
                        : pos
                        ? lang === 'ar'
                          ? `في الانتظار · ترتيبك ${numArabo(pos, lang)}`
                          : `In attesa · sei il ${pos}°`
                        : t('aulaStudioStatoInAttesa', lang)}
                    </Text>
                  </View>
                  {!confermata && !postoNonOttenuto && (
                    <Text style={styles.cardPrenotazioneDettaglio}>
                      {lang === 'ar' ? 'إذا انسحب أحد، ستأخذ مكانه وستصلك رسالة.' : 'Se qualcuno si ritira, il posto passa a te e ricevi un messaggio.'}
                    </Text>
                  )}
                </View>
                {puoCancellare && (
                  <TouchableOpacity accessibilityRole="button" style={styles.bottoneAnnulla} onPress={() => annullaPrenotazione(p)}>
                    <Text style={styles.bottoneAnnullaText}>{t('cancella', lang) || 'Annulla'}</Text>
                  </TouchableOpacity>
                )}
              </View>
            );
          })
        )}
      </View>
    </ScrollView>
  );
}

const getStyles = (colors: Record<string, string>, isRTL: boolean) =>
  StyleSheet.create({
    container: { flex: 1, backgroundColor: colors.bg },
    formWrap: { maxWidth: 480, width: '100%', alignSelf: 'center' },
    titolo: { fontSize: 22, fontWeight: '700', color: colors.textMain, marginBottom: 16 },
    tabRow: { flexDirection: 'row', marginBottom: 20, backgroundColor: colors.surfaceAlt, borderRadius: 12, padding: 4 },
    tabBtn: { flex: 1, paddingVertical: 10, borderRadius: 9, alignItems: 'center' },
    tabBtnAttivo: { backgroundColor: colors.primary },
    tabBtnText: { color: colors.textMuted, fontWeight: '600', fontSize: 13 },
    tabBtnTextAttivo: { color: colors.primaryText },
    etichetta: { color: colors.textSub, fontWeight: '600', marginBottom: 8, marginTop: 14, fontSize: 13 },
    testoInfo: { color: colors.textMuted, fontSize: 14, marginTop: 8 },
    rigaAule: { flexDirection: 'row', gap: 8 },
    chipAula: {
      paddingVertical: 10,
      paddingHorizontal: 14,
      borderRadius: 10,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.surface,
      marginRight: 8,
    },
    chipAulaAttiva: { backgroundColor: colors.primary, borderColor: colors.primary },
    chipAulaText: { color: colors.textMain, fontWeight: '600' },
    chipAulaTextAttiva: { color: colors.primaryText },
    rigaCaselleScelta: { flexDirection: 'row', gap: 10, marginBottom: 6 },
    casellaScelta: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      backgroundColor: colors.surfaceAlt,
      borderWidth: 2,
      borderColor: colors.primary,
      borderRadius: 10,
      paddingVertical: 12,
      paddingHorizontal: 12,
    },
    casellaSceltaText: { color: colors.textMain, fontSize: 14, fontWeight: '600', flex: 1 },
    casellaSceltaIcona: { color: colors.textMuted, fontSize: 13, marginLeft: 6 },
    overlay: { flex: 1, backgroundColor: colors.overlay, justifyContent: 'center', padding: 20 },
    modalContentFixed: {
      backgroundColor: colors.bg,
      borderRadius: 16,
      borderWidth: 1,
      borderColor: colors.border,
      maxHeight: '85%',
      padding: 18,
      flexDirection: 'column',
      maxWidth: 480,
      width: '100%',
      alignSelf: 'center',
    },
    modalHeaderFixed: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 },
    // Spazio verso il pulsante "✕": in RTL il mirroring nativo lo sposta a sinistra del
    // titolo, quindi il padding va sul lato opposto rispetto a LTR.
    modalTitle: { color: colors.textMain, fontSize: 18, fontWeight: '700', flex: 1, paddingRight: isRTL ? 0 : 8, paddingLeft: isRTL ? 8 : 0 },
    closeText: { color: colors.textMain, fontSize: 18 },
    rigaFasce: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 12 },
    chipFascia: {
      paddingVertical: 10,
      paddingHorizontal: 12,
      borderRadius: 10,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.surface,
      marginRight: 8,
      marginBottom: 8,
      minWidth: 130,
    },
    chipFasciaAttiva: { backgroundColor: colors.primary, borderColor: colors.primary },
    chipFasciaDisabilitata: { opacity: 0.45 },
    chipFasciaOrario: { color: colors.textMain, fontWeight: '700', fontSize: 14 },
    chipFasciaPosti: { color: colors.textMuted, fontSize: 12, marginTop: 2 },
    chipFasciaPostiPieno: { color: colors.warning, fontWeight: '600' },
    chipFasciaTextAttiva: { color: colors.primaryText },
    bottonePrimario: { backgroundColor: colors.primary, borderRadius: 12, paddingVertical: 14, alignItems: 'center', marginTop: 16 },
    bottonePrimarioText: { color: colors.primaryText, fontWeight: '700', fontSize: 15 },
    bannerBloccato: { backgroundColor: colors.danger, borderRadius: 10, padding: 12, marginTop: 12 },
    bannerBloccatoText: { color: '#fff', fontWeight: '600' },
    bannerAvviso: { backgroundColor: colors.warning, borderRadius: 10, padding: 12, marginTop: 12 },
    bannerAvvisoText: { color: colors.warningText, fontWeight: '600' },
    bannerSospeso: { backgroundColor: colors.surfaceAlt, borderWidth: 1, borderColor: colors.border, borderRadius: 12, padding: 16, marginTop: 8 },
    bannerSospesoTitolo: { color: colors.textMain, fontWeight: '700', fontSize: 16, marginBottom: 6 },
    bannerSospesoTesto: { color: colors.textMuted, fontSize: 14, lineHeight: 20 },
    cardPrenotazione: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: colors.surface,
      borderRadius: 12,
      borderWidth: 1,
      borderColor: colors.border,
      padding: 14,
      marginBottom: 10,
    },
    cardPrenotazioneAula: { color: colors.textMain, fontWeight: '700', fontSize: 15 },
    cardPrenotazioneDettaglio: { color: colors.textMuted, marginTop: 2 },
    badgeStato: { alignSelf: 'flex-start', borderRadius: 999, paddingHorizontal: 10, paddingVertical: 3, marginTop: 6 },
    badgeStatoText: { fontWeight: '700', fontSize: 12 },
    bottoneAnnulla: { borderWidth: 1, borderColor: colors.danger, borderRadius: 8, paddingVertical: 8, paddingHorizontal: 12 },
    bottoneAnnullaText: { color: colors.danger, fontWeight: '700' },
    testoFasciaIniziata: { color: colors.textMuted, fontSize: 12, maxWidth: 90, textAlign: 'right' },
    // ---- Pagina unica (giorno → orario → Prenota → Le mie prenotazioni) ----
    rigaTitolo: { flexDirection: 'row', alignItems: 'center', marginBottom: 14, gap: 8 },
    testoPallini: { color: colors.textMuted, fontSize: 12, fontWeight: '600' },
    bannerProssima: { backgroundColor: colors.success, borderRadius: 12, paddingVertical: 10, paddingHorizontal: 14, marginBottom: 14 },
    bannerProssimaEtichetta: { color: '#fff', fontSize: 12, opacity: 0.9 },
    bannerProssimaTesto: { color: '#fff', fontSize: 15, fontWeight: '700', marginTop: 2 },
    passo: { color: colors.textMain, fontWeight: '700', fontSize: 15, marginTop: 16, marginBottom: 8 },
    passoNota: { color: colors.textMuted, fontWeight: '400', fontSize: 13 },
    rigaGiorni: { flexDirection: 'row', gap: 6 },
    chipGiorno: {
      flex: 1,
      minWidth: 52,
      alignItems: 'center',
      justifyContent: 'center',
      paddingVertical: 8,
      borderRadius: 10,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.surface,
    },
    chipAltraData: { flex: 1.3, borderStyle: 'dashed' },
    chipGiornoAttivo: { backgroundColor: colors.primary, borderColor: colors.primary, borderStyle: 'solid' },
    chipGiornoNome: { color: colors.textMuted, fontSize: 12, fontWeight: '600' },
    chipGiornoNumero: { color: colors.textMain, fontSize: 16, fontWeight: '700', marginTop: 2 },
    chipGiornoTestoAttivo: { color: colors.primaryText },
    listaFasce: { borderWidth: 1, borderColor: colors.border, borderRadius: 12, backgroundColor: colors.surface, overflow: 'hidden' },
    rigaFascia: { flexDirection: 'row', alignItems: 'center', paddingVertical: 12, paddingHorizontal: 12, borderBottomWidth: 1, borderColor: colors.border, gap: 10 },
    rigaFasciaAttiva: { backgroundColor: colors.surfaceAlt },
    casella: { width: 20, height: 20, borderRadius: 6, borderWidth: 2, borderColor: colors.border, alignItems: 'center', justifyContent: 'center' },
    casellaAttiva: { backgroundColor: colors.primary, borderColor: colors.primary },
    casellaSpunta: { color: colors.primaryText, fontSize: 12, fontWeight: '800' },
    rigaFasciaOrario: { color: colors.textMain, fontWeight: '700', fontSize: 14, flex: 1 },
    rigaFasciaPosti: { fontSize: 12, fontWeight: '600' },
  });
