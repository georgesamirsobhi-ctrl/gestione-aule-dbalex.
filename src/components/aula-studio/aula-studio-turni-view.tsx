// ============================================================================
// AULA STUDIO — Vista Insegnante: griglia della settimana (orari × giorni) per
// l'aula scelta. In ogni casella si vede subito se il turno è tuo, in attesa,
// già coperto da un collega o libero: toccando "+" si chiede quel turno.
// La richiesta va alla segreteria/preside/vice preside/direttore per conferma;
// una volta confermata, l'insegnante apre la pagina Appello, limitata a quella
// aula/giorno/fascia (sbloccata pochi minuti prima — vedi AulaStudioResponsabileView).
// ============================================================================
import { useEffect, useMemo, useRef, useState } from 'react';
import { Modal, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';

import AulaStudioResponsabileView from './aula-studio-responsabile-view';
import { aulaStudioTipoScuolaConsentito, TIPI_REGISTRO_AULA_STUDIO } from './aula-studio-constants';
import { richiediTurno, scaduraTurno, useAulaStudioAule, useAulaStudioConfig, useAulaStudioTurni } from './aula-studio-data';
import {
  AULA_STUDIO_CONFIG_DEFAULT,
  fasciaGiaIniziata,
  fasciaTerminata,
  formattaSettimana,
  inizioSettimana,
  isGiornoLavorativo,
  nomeAulaStudio,
  NOMI_GIORNI_BREVI,
  oggiIso,
  parseFasciaStringa,
  spostaGiorno,
} from './aula-studio-utils';
import { AulaStudioSharedProps, RichiestaTurno } from './aula-studio-types';
import { numArabo, dataArabo } from '../../utils/numeri-arabo';

type StatoCasella =
  | { tipo: 'mio'; richiesta: RichiestaTurno }
  | { tipo: 'attesa'; richiesta: RichiestaTurno }
  | { tipo: 'collega'; nome: string }
  | { tipo: 'libero' }
  | { tipo: 'passato' }
  | { tipo: 'chiuso' };

export default function AulaStudioTurniView(props: AulaStudioSharedProps) {
  const {
    db,
    user,
    userName,
    lang,
    colors,
    t,
    mostraAlert,
    registraAttivita,
    inviaNotificaConPreferenza,
    gestoriAulaStudio,
    richiestaTurnoDaAprireId,
    onRichiestaTurnoAperta,
  } = props;
  const styles = useMemo(() => getStyles(colors), [colors]);

  const { configPerAula } = useAulaStudioConfig(db);
  const { turni } = useAulaStudioTurni(db);
  const { aule } = useAulaStudioAule(db);

  const [aulaId, setAulaId] = useState<string>('');
  const configAula = configPerAula[aulaId] || AULA_STUDIO_CONFIG_DEFAULT;
  const aulaCorrente = aule.find((a) => a.id === aulaId);

  // Sceglie automaticamente la prima aula disponibile appena l'elenco (dinamico) è pronto.
  useEffect(() => {
    if (aulaId || aule.length === 0) return;
    setAulaId(aule[0].id);
  }, [aulaId, aule]);

  const [settimana, setSettimana] = useState<string>(inizioSettimana(oggiIso()));
  const [richiestaDaConfermare, setRichiestaDaConfermare] = useState<{ data: string; fascia: string } | null>(null);
  const [invioInCorso, setInvioInCorso] = useState(false);
  const [appelloAperto, setAppelloAperto] = useState<{ aulaId: string; data: string; fascia: string } | null>(null);

  const mieRichieste = useMemo(
    () => turni.filter((r) => r.insegnanteUid === user?.uid).sort((a, b) => b.creatoTimestamp - a.creatoTimestamp),
    [turni, user?.uid]
  );

  // Deep-link da una notifica (esito richiesta): porta alla settimana e all'aula del turno.
  useEffect(() => {
    if (!richiestaTurnoDaAprireId) return;
    const r = mieRichieste.find((x) => x.id === richiestaTurnoDaAprireId);
    if (r) {
      setAulaId(r.aulaId);
      setSettimana(inizioSettimana(r.data));
    }
    onRichiestaTurnoAperta?.();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [richiestaTurnoDaAprireId]);

  // Scadenza automatica lato client (ridondante rispetto a quella nella vista Responsabile, innocua).
  const scaduteProcessate = useRef<Set<string>>(new Set());
  useEffect(() => {
    const adesso = new Date();
    mieRichieste
      .filter((r) => r.stato === 'in attesa')
      .forEach((r) => {
        if (scaduteProcessate.current.has(r.id)) return;
        const tutteTerminate = r.fasce.every((fStr) => {
          const f = parseFasciaStringa(fStr);
          return f ? fasciaTerminata(r.data, f, adesso) : true;
        });
        if (!tutteTerminate) return;
        scaduteProcessate.current.add(r.id);
        scaduraTurno(db, r.id).catch(() => {});
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mieRichieste]);

  // Giorni di scuola della settimana mostrata (niente venerdì/domenica/ferie).
  const giorniSettimana = useMemo(
    () => Array.from({ length: 7 }, (_, i) => spostaGiorno(settimana, i)).filter((g) => isGiornoLavorativo(g, configAula.ferieExtra)),
    [settimana, configAula.ferieExtra]
  );
  const nomeGiornoBreve = (iso: string) => {
    const d = new Date(Number(iso.substring(0, 4)), Number(iso.substring(5, 7)) - 1, Number(iso.substring(8, 10)));
    return (NOMI_GIORNI_BREVI[lang] || NOMI_GIORNI_BREVI.it)[(d.getDay() + 6) % 7];
  };
  const giornoMese = (iso: string) => numArabo(`${iso.substring(8, 10)}/${iso.substring(5, 7)}`, lang);

  const statoCasella = (data: string, fasciaStr: string): StatoCasella => {
    const delGiorno = turni.filter((r) => r.aulaId === aulaId && r.data === data && r.fasce.includes(fasciaStr));
    const mio = delGiorno.find((r) => r.insegnanteUid === user?.uid && (r.stato === 'confermata' || r.stato === 'in attesa'));
    if (mio) return mio.stato === 'confermata' ? { tipo: 'mio', richiesta: mio } : { tipo: 'attesa', richiesta: mio };
    const collega = delGiorno.find((r) => r.stato === 'confermata');
    if (collega) return { tipo: 'collega', nome: (collega.insegnanteNome || '').split(' ').slice(-1)[0] || collega.insegnanteNome };
    const f = parseFasciaStringa(fasciaStr);
    if (f && fasciaGiaIniziata(data, f)) return { tipo: 'passato' };
    return { tipo: 'libero' };
  };

  // "Oggi sei di turno": il primo turno confermato di oggi non ancora finito.
  const turnoDiOggi = useMemo(() => {
    const oggi = oggiIso();
    const adesso = new Date();
    const elenco: { aulaId: string; aulaNome: string; data: string; fascia: string }[] = [];
    mieRichieste
      .filter((r) => r.stato === 'confermata' && r.data === oggi)
      .forEach((r) =>
        r.fasce.forEach((fStr) => {
          const f = parseFasciaStringa(fStr);
          if (f && !fasciaTerminata(r.data, f, adesso)) elenco.push({ aulaId: r.aulaId, aulaNome: r.aulaNome, data: r.data, fascia: fStr });
        })
      );
    return elenco.sort((a, b) => a.fascia.localeCompare(b.fascia))[0] || null;
  }, [mieRichieste]);

  // Prossimi turni (confermati o in attesa) da oggi in poi.
  const prossimiTurni = useMemo(() => {
    const adesso = new Date();
    const righe: { r: RichiestaTurno; fascia: string }[] = [];
    mieRichieste
      .filter((r) => r.stato === 'confermata' || r.stato === 'in attesa')
      .forEach((r) =>
        r.fasce.forEach((fStr) => {
          const f = parseFasciaStringa(fStr);
          if (f && !fasciaTerminata(r.data, f, adesso)) righe.push({ r, fascia: fStr });
        })
      );
    return righe.sort((a, b) => (a.r.data + a.fascia).localeCompare(b.r.data + b.fascia)).slice(0, 8);
  }, [mieRichieste]);

  const inviaRichiesta = async (data: string, fascia: string) => {
    if (!user?.uid || !aulaCorrente) return;
    setInvioInCorso(true);
    try {
      const id = await richiediTurno(db, {
        insegnanteUid: user.uid,
        insegnanteNome: userName,
        insegnanteEmail: user.email || null,
        aulaId,
        aulaNome: aulaCorrente.nome,
        data,
        fasce: [fascia],
      });
      await registraAttivita(TIPI_REGISTRO_AULA_STUDIO.RICHIESTA_TURNO, `${userName} — ${aulaCorrente.nome} ${data} ${fascia}`);
      const gestoriDaAvvisare = (gestoriAulaStudio || []).filter((g) => {
        const tipoConsentito = aulaStudioTipoScuolaConsentito(g.role || '');
        return !tipoConsentito || tipoConsentito === aulaCorrente.tipoScuola;
      });
      await Promise.all(
        gestoriDaAvvisare.map((g) =>
          inviaNotificaConPreferenza(
            g.uid,
            'richiesta_turno_aula_studio',
            lang === 'ar' ? 'طلب مناوبة جديد' : 'Nuova richiesta di turno',
            `${userName} — ${aulaCorrente.nome} — ${data} — ${fascia}`,
            { richiestaTurnoId: id }
          )
        )
      );
      setRichiestaDaConfermare(null);
      mostraAlert('', lang === 'ar' ? 'تم إرسال الطلب. ستصلك رسالة عند التأكيد.' : 'Richiesta inviata. Riceverai un messaggio quando viene confermata.');
    } catch (e: any) {
      mostraAlert(t('errore', lang), e?.message || 'Errore');
    } finally {
      setInvioInCorso(false);
    }
  };

  const tocca = (data: string, fasciaStr: string, stato: StatoCasella) => {
    if (stato.tipo === 'libero') {
      setRichiestaDaConfermare({ data, fascia: fasciaStr });
    } else if (stato.tipo === 'mio') {
      const f = parseFasciaStringa(fasciaStr);
      if (f && fasciaTerminata(data, f)) {
        mostraAlert('', lang === 'ar' ? 'هذه المناوبة انتهت.' : 'Questo turno è già finito.');
        return;
      }
      setAppelloAperto({ aulaId, data, fascia: fasciaStr });
    } else if (stato.tipo === 'attesa') {
      mostraAlert('', lang === 'ar' ? 'طلبك بانتظار التأكيد.' : 'La tua richiesta è in attesa di conferma.');
    }
  };

  if (appelloAperto) {
    return (
      <View style={{ flex: 1 }}>
        <TouchableOpacity accessibilityRole="button" style={styles.bottoneChiudiAppello} onPress={() => setAppelloAperto(null)}>
          <Text style={styles.bottoneChiudiAppelloText}>{`‹ ${lang === 'ar' ? 'رجوع' : 'Indietro'}`}</Text>
        </TouchableOpacity>
        <AulaStudioResponsabileView {...props} restrizione={appelloAperto} />
      </View>
    );
  }

  const fasce = configAula?.fasce || [];

  return (
    <ScrollView style={styles.container} contentContainerStyle={{ padding: 16 }}>
      <View style={styles.contenutoWrap}>
        <Text style={styles.titolo}>{lang === 'ar' ? 'مناوباتي في قاعة الدراسة' : 'I miei turni in Aula Studio'}</Text>

        {turnoDiOggi && (
          <View style={styles.bannerOggi}>
            <View style={{ flex: 1 }}>
              <Text style={styles.bannerOggiEtichetta}>
                {lang === 'ar' ? 'اليوم أنت مناوب' : 'Oggi sei di turno'} · {numArabo(turnoDiOggi.fascia, lang)}
              </Text>
              <Text style={styles.bannerOggiTesto}>
                {nomeAulaStudio(aule.find((a) => a.id === turnoDiOggi.aulaId), lang) || turnoDiOggi.aulaNome}
              </Text>
            </View>
            <TouchableOpacity accessibilityRole="button" style={styles.bottoneAppello} onPress={() => setAppelloAperto(turnoDiOggi)}>
              <Text style={styles.bottoneAppelloText}>{lang === 'ar' ? 'الحضور ›' : 'Appello ›'}</Text>
            </TouchableOpacity>
          </View>
        )}

        <View style={styles.rigaAule}>
          {aule.map((a) => (
            <TouchableOpacity accessibilityRole="button" key={a.id} style={[styles.chipAula, aulaId === a.id && styles.chipAulaAttiva]} onPress={() => setAulaId(a.id)}>
              <Text style={[styles.chipAulaText, aulaId === a.id && styles.chipAulaTextAttiva]}>{nomeAulaStudio(a, lang)}</Text>
            </TouchableOpacity>
          ))}
        </View>

        <View style={styles.navSettimana}>
          <TouchableOpacity accessibilityRole="button" accessibilityLabel={lang === 'ar' ? 'السابق' : 'Precedente'} style={styles.freccia} onPress={() => setSettimana((s) => spostaGiorno(s, -7))}>
            <Text style={styles.frecciaText}>‹</Text>
          </TouchableOpacity>
          <Text style={styles.testoSettimana}>{numArabo(formattaSettimana(settimana, lang), lang)}</Text>
          <TouchableOpacity accessibilityRole="button" accessibilityLabel={lang === 'ar' ? 'التالي' : 'Successivo'} style={styles.freccia} onPress={() => setSettimana((s) => spostaGiorno(s, 7))}>
            <Text style={styles.frecciaText}>›</Text>
          </TouchableOpacity>
        </View>

        {fasce.length === 0 || giorniSettimana.length === 0 ? (
          <Text style={styles.testoInfo}>{lang === 'ar' ? 'لا توجد حصص في هذا الأسبوع.' : 'Nessuna fascia oraria in questa settimana.'}</Text>
        ) : (
          <View style={styles.griglia}>
            <View style={styles.rigaGriglia}>
              <View style={styles.cellaOrario} />
              {giorniSettimana.map((g) => (
                <View key={g} style={styles.cellaIntestazione}>
                  <Text style={[styles.intestazioneGiorno, g === oggiIso() && { color: colors.accento }]}>{nomeGiornoBreve(g)}</Text>
                  <Text style={[styles.intestazioneData, g === oggiIso() && { color: colors.accento }]}>{giornoMese(g)}</Text>
                </View>
              ))}
            </View>
            {fasce.map((f) => {
              const fasciaStr = `${f.inizio}-${f.fine}`;
              return (
                <View key={fasciaStr} style={styles.rigaGriglia}>
                  <View style={styles.cellaOrario}>
                    <Text style={styles.testoOrario}>{numArabo(f.inizio, lang)}</Text>
                  </View>
                  {giorniSettimana.map((g) => {
                    const stato = statoCasella(g, fasciaStr);
                    const stile =
                      stato.tipo === 'mio'
                        ? styles.cellaMia
                        : stato.tipo === 'attesa'
                        ? styles.cellaAttesa
                        : stato.tipo === 'collega'
                        ? styles.cellaCollega
                        : stato.tipo === 'libero'
                        ? styles.cellaLibera
                        : styles.cellaPassata;
                    const testo =
                      stato.tipo === 'mio'
                        ? lang === 'ar' ? 'لك' : 'Tuo'
                        : stato.tipo === 'attesa'
                        ? lang === 'ar' ? 'انتظار' : 'Attesa'
                        : stato.tipo === 'collega'
                        ? stato.nome
                        : stato.tipo === 'libero'
                        ? '+'
                        : '—';
                    const coloreTesto =
                      stato.tipo === 'mio'
                        ? '#FFFFFF'
                        : stato.tipo === 'attesa'
                        ? colors.warningText
                        : stato.tipo === 'libero'
                        ? colors.primary
                        : colors.textMuted;
                    return (
                      <TouchableOpacity accessibilityRole="button"
                        key={g}
                        style={[styles.cella, stile]}
                        disabled={stato.tipo === 'collega' || stato.tipo === 'passato'}
                        onPress={() => tocca(g, fasciaStr, stato)}
                      >
                        <Text style={[styles.testoCella, { color: coloreTesto }, stato.tipo === 'libero' && { fontSize: 18 }]} numberOfLines={1}>
                          {testo}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              );
            })}
          </View>
        )}
        <Text style={styles.legenda}>
          {lang === 'ar'
            ? 'اضغط + لطلب المناوبة · أخضر: لك · أصفر: بانتظار التأكيد · رمادي: لزميل'
            : 'Tocca + per chiedere il turno · Verde: tuo · Giallo: in attesa · Grigio: di un collega'}
        </Text>

        <Text style={styles.titoloSezione}>{lang === 'ar' ? 'مناوباتي القادمة' : 'I miei prossimi turni'}</Text>
        {prossimiTurni.length === 0 ? (
          <Text style={styles.testoInfo}>{lang === 'ar' ? 'لا توجد مناوبات قادمة.' : 'Nessun turno in programma.'}</Text>
        ) : (
          prossimiTurni.map(({ r, fascia }) => {
            const confermato = r.stato === 'confermata';
            return (
              <View key={`${r.id}-${fascia}`} style={styles.rigaProssimo}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.rigaProssimoTesto}>
                    {nomeGiornoBreve(r.data)} {giornoMese(r.data)} · {numArabo(fascia, lang)}
                  </Text>
                  <Text style={styles.rigaProssimoSub}>{nomeAulaStudio(aule.find((a) => a.id === r.aulaId), lang) || r.aulaNome}</Text>
                </View>
                <View style={[styles.badgeStato, { backgroundColor: confermato ? colors.success : colors.warning }]}>
                  <Text style={[styles.badgeStatoText, { color: confermato ? '#FFFFFF' : colors.warningText }]}>
                    {confermato ? (lang === 'ar' ? 'مؤكَّد' : 'Confermato') : lang === 'ar' ? 'قيد الانتظار' : 'In attesa'}
                  </Text>
                </View>
              </View>
            );
          })
        )}
      </View>

      <Modal visible={!!richiestaDaConfermare} transparent animationType="fade" onRequestClose={() => setRichiestaDaConfermare(null)}>
        <TouchableOpacity style={styles.overlay} activeOpacity={1} onPress={() => setRichiestaDaConfermare(null)}>
          <TouchableOpacity activeOpacity={1} style={styles.boxConferma} onPress={() => {}}>
            <Text style={styles.titoloConferma}>{lang === 'ar' ? 'طلب هذه المناوبة؟' : 'Chiedi questo turno?'}</Text>
            {richiestaDaConfermare && (
              <Text style={styles.testoConferma}>
                {nomeAulaStudio(aulaCorrente, lang)}
                {'\n'}
                {dataArabo(richiestaDaConfermare.data, lang)} · {numArabo(richiestaDaConfermare.fascia, lang)}
              </Text>
            )}
            <View style={{ flexDirection: 'row', gap: 10, marginTop: 14 }}>
              <TouchableOpacity accessibilityRole="button" style={[styles.bottoneSecondario, { flex: 1 }]} onPress={() => setRichiestaDaConfermare(null)}>
                <Text style={styles.bottoneSecondarioText}>{t('annulla', lang) || 'Annulla'}</Text>
              </TouchableOpacity>
              <TouchableOpacity accessibilityRole="button"
                style={[styles.bottonePrimario, { flex: 1 }, invioInCorso && { opacity: 0.6 }]}
                disabled={invioInCorso}
                onPress={() => richiestaDaConfermare && inviaRichiesta(richiestaDaConfermare.data, richiestaDaConfermare.fascia)}
              >
                <Text style={styles.bottonePrimarioText}>{lang === 'ar' ? 'اطلب' : 'Chiedi'}</Text>
              </TouchableOpacity>
            </View>
          </TouchableOpacity>
        </TouchableOpacity>
      </Modal>
    </ScrollView>
  );
}

const getStyles = (colors: Record<string, string>) =>
  StyleSheet.create({
    container: { flex: 1, backgroundColor: colors.bg },
    contenutoWrap: { maxWidth: 868, width: '100%', alignSelf: 'center' },
    titolo: { fontSize: 20, fontWeight: '700', color: colors.textMain, marginBottom: 14 },
    bannerOggi: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: colors.primary,
      borderRadius: 12,
      paddingVertical: 10,
      paddingHorizontal: 14,
      marginBottom: 14,
      gap: 10,
    },
    bannerOggiEtichetta: { color: colors.primaryText, fontSize: 12, opacity: 0.9 },
    bannerOggiTesto: { color: colors.primaryText, fontSize: 15, fontWeight: '700', marginTop: 2 },
    bottoneAppello: { backgroundColor: colors.surface, borderRadius: 8, paddingVertical: 8, paddingHorizontal: 12 },
    bottoneAppelloText: { color: colors.accento, fontWeight: '700' },
    rigaAule: { flexDirection: 'row', marginBottom: 12, flexWrap: 'wrap', gap: 8 },
    chipAula: { flexGrow: 1, alignItems: 'center', paddingVertical: 9, paddingHorizontal: 14, borderRadius: 10, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface },
    chipAulaAttiva: { backgroundColor: colors.primary, borderColor: colors.primary },
    chipAulaText: { color: colors.textMain, fontWeight: '600' },
    chipAulaTextAttiva: { color: colors.primaryText },
    navSettimana: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 },
    freccia: { width: 34, height: 34, borderRadius: 17, backgroundColor: colors.surfaceAlt, alignItems: 'center', justifyContent: 'center' },
    frecciaText: { fontSize: 18, color: colors.textMain },
    testoSettimana: { color: colors.textMain, fontWeight: '700', fontSize: 14 },
    griglia: { gap: 5 },
    rigaGriglia: { flexDirection: 'row', gap: 5, alignItems: 'stretch' },
    cellaOrario: { width: 46, justifyContent: 'center' },
    testoOrario: { color: colors.textMuted, fontSize: 12, fontWeight: '600' },
    cellaIntestazione: { flex: 1, alignItems: 'center', paddingBottom: 2 },
    intestazioneGiorno: { color: colors.textMuted, fontSize: 12, fontWeight: '700' },
    intestazioneData: { color: colors.textMuted, fontSize: 12 },
    cella: { flex: 1, minHeight: 40, borderRadius: 8, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 2 },
    cellaMia: { backgroundColor: colors.success },
    cellaAttesa: { backgroundColor: colors.warning },
    cellaCollega: { backgroundColor: colors.surfaceAlt },
    cellaLibera: { borderWidth: 1, borderStyle: 'dashed', borderColor: colors.primary, backgroundColor: colors.surface },
    cellaPassata: { backgroundColor: colors.surface, opacity: 0.45 },
    testoCella: { fontSize: 12, fontWeight: '700' },
    legenda: { color: colors.textMuted, fontSize: 12, marginTop: 10, marginBottom: 6 },
    titoloSezione: { fontSize: 15, fontWeight: '700', color: colors.textMain, marginTop: 18, marginBottom: 8 },
    testoInfo: { color: colors.textMuted, fontSize: 13 },
    rigaProssimo: { flexDirection: 'row', alignItems: 'center', paddingVertical: 9, borderBottomWidth: 1, borderColor: colors.border, gap: 8 },
    rigaProssimoTesto: { color: colors.textMain, fontSize: 13, fontWeight: '600' },
    rigaProssimoSub: { color: colors.textMuted, fontSize: 12, marginTop: 2 },
    badgeStato: { borderRadius: 20, paddingHorizontal: 10, paddingVertical: 4 },
    badgeStatoText: { fontSize: 12, fontWeight: '700' },
    bottoneChiudiAppello: { padding: 16, paddingBottom: 0 },
    bottoneChiudiAppelloText: { color: colors.accento, fontWeight: '700', fontSize: 14 },
    overlay: { flex: 1, backgroundColor: colors.overlay, justifyContent: 'center', padding: 20 },
    boxConferma: {
      backgroundColor: colors.bg,
      borderRadius: 16,
      borderWidth: 1,
      borderColor: colors.border,
      padding: 18,
      maxWidth: 360,
      width: '100%',
      alignSelf: 'center',
    },
    titoloConferma: { color: colors.textMain, fontSize: 16, fontWeight: '700', marginBottom: 8 },
    testoConferma: { color: colors.textMain, fontSize: 14, lineHeight: 20 },
    bottonePrimario: { backgroundColor: colors.primary, borderRadius: 10, paddingVertical: 12, alignItems: 'center' },
    bottonePrimarioText: { color: colors.primaryText, fontWeight: '700' },
    bottoneSecondario: { borderWidth: 1, borderColor: colors.border, borderRadius: 10, paddingVertical: 12, alignItems: 'center' },
    bottoneSecondarioText: { color: colors.textMain, fontWeight: '600' },
  });
