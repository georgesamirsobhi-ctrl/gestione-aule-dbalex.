// Colori del tema (scuro/chiaro) e fogli di stile principali dell'app.
import { Platform, StatusBar, StyleSheet } from 'react-native';

export const ANDROID_STATUSBAR_HEIGHT = Platform.OS === 'android' ? (StatusBar.currentHeight || 24) : 0;
export const FONT_FAMILY = Platform.select({
  web: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif',
  android: 'sans-serif',
  default: 'System'
});


export const getThemeColors = (isDark) => ({
  bg: isDark ? '#151E2E' : '#EDEBE4',
  surface: isDark ? '#1E2838' : '#F9F8F4',
  surfaceAlt: isDark ? '#242F42' : '#F2F0EA',
  border: isDark ? '#3C4A63' : '#DFDCD2',
  textMain: isDark ? '#F5F7FA' : '#2B2A24',
  textMuted: isDark ? '#98A6BA' : '#66635A',
  textSub: isDark ? '#CDD7E3' : '#423F38',
  primary: '#C9A227',
  primaryText: '#111827',
  danger: isDark ? '#F87171' : '#B0352D',
  success: isDark ? '#34D399' : '#2B7049',
  warning: isDark ? '#FBBF24' : '#875708',
  warningText: isDark ? '#2B2A24' : '#FFFFFF',
  // Oro leggibile come TESTO (l'oro pieno su sfondo chiaro ha contrasto 2,3: serve almeno 4,5).
  accento: isDark ? '#C9A227' : '#7A5D0A',
  // Testo sopra verde, rosso e giallo pieni.
  testoSuStato: isDark ? '#0F172A' : '#FFFFFF',
  moveBtn: isDark ? '#3F4D67' : '#D6D3C8',
  altRow: isDark ? '#1A2434' : '#EFEDE6',
  overlay: isDark ? 'rgba(15,21,33,0.75)' : 'rgba(40,40,36,0.40)',
  placeholder: isDark ? '#8FA0B6' : '#8C8980',
  shadow: isDark ? '#000000' : '#2B2A24',
  watermarkOpacity: isDark ? 0.14 : 0.10
});



// --- Funzione per l'ombra (soft shadow) ---
export const softShadow = (colors: any, opacity = 0.08, radius = 8, y = 2) => ({
  shadowColor: colors.shadow,
  shadowOffset: { width: 0, height: y },
  shadowOpacity: opacity,
  shadowRadius: radius,
  elevation: Math.max(1, Math.round(radius / 3))
});

// --- Funzione per il date picker della data di nascita (profilo) ---
// (questa funzione era già usata nella UI ma non ancora definita)
// --- Stili dinamici (tutti i fogli di stile dell'app) ---
export const getDynamicStyles = (colors: any, isRTL: any) => StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.bg,
    paddingTop: ANDROID_STATUSBAR_HEIGHT,
    ...(Platform.OS === 'web' ? ({ height: '100dvh', maxHeight: '100dvh', overflow: 'hidden' } as any) : {}),
  },


  // ---- Schermata di autenticazione ----
  authBox: { flex: 1, width: '100%' },
  contentWatermark: {
    position: 'absolute',
    opacity: colors.watermarkOpacity,
  },
  authBackground: { flex: 1, width: '100%' },
  // Riquadro dietro al modulo: i testi restano leggibili sopra la foto.
  authPannello: Platform.OS === 'web'
    ? { backgroundColor: colors.surface, borderRadius: 16, borderWidth: 1, borderColor: colors.border, padding: 20 }
    : {},
  authWatermarkWrap: {
    // MODIFICATO: era centrato a schermo intero (alignItems/justifyContent:
    // 'center'), il che lo faceva finire esattamente dietro ai campi
    // Email/Password (anch'essi centrati nella metà inferiore dello
    // schermo), dando l'impressione che il logo fosse "incollato" alle
    // caselle di accesso. Ora è ancorato in alto, nell'area del titolo, ben
    // sopra al modulo di login.
    ...StyleSheet.absoluteFill,
    backgroundColor: colors.bg,
    alignItems: 'center',
    justifyContent: 'flex-start',
    paddingTop: '12%',
  },
  authWatermarkFixed: {
    width: 220,
    height: 220,
    opacity: colors.watermarkOpacity,
  },
  authOverlay: {
    ...StyleSheet.absoluteFill,
    backgroundColor: 'rgba(10,14,22,0.60)',
  },
  authTopBar: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 8,
    paddingHorizontal: 20,
    paddingTop: 12,
  },
  authCenter: {
    flexGrow: 1,
    justifyContent: 'center',
    paddingHorizontal: Platform.OS === 'web' ? 16 : 24,
    paddingTop: 16,
    paddingBottom: 40,
    maxWidth: 420,
    alignSelf: 'center',
    width: '100%',
  },
  forgotPasswordText: {
    color: colors.accento,
    fontSize: 13,
    fontWeight: '600',
  },

  // ---- Campi di input ----
  input: {
    backgroundColor: colors.surface,
    color: colors.textMain,
    padding: 14,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.border,
    marginBottom: 12,
    fontSize: Platform.OS === 'web' ? 15 : 15,
  },
  passwordFieldRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  passwordInput: {
    flex: 1,
    marginBottom: 12,
    [isRTL ? 'paddingLeft' : 'paddingRight']: 44,
  },
  passwordToggleBtn: {
    position: 'absolute',
    [isRTL ? 'left' : 'right']: 12,
    top: 0,
    bottom: 12,
    justifyContent: 'center',
    alignItems: 'center',
  },
  passwordToggleIcon: { fontSize: 18 },

  // ---- Pulsanti ----
  primaryButton: {
    backgroundColor: colors.primary,
    padding: 15,
    borderRadius: 12,
    alignItems: 'center',
    ...softShadow(colors, 0.18, 6, 3),
  },
  buttonText: {
    color: colors.primaryText,
    fontWeight: '700',
    fontSize: Platform.OS === 'web' ? 16 : 16,
  },
  switchAuthText: {
    color: colors.textMuted,
    textAlign: 'center',
    marginTop: 16,
  },
  primaryButtonSmall: {
    backgroundColor: colors.primary,
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 10,
  },
  buttonTextSmall: {
    color: colors.primaryText,
    fontWeight: '700',
    fontSize: 14,
  },

  // ---- Header ----
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 16,
    paddingTop: 14,
    paddingVertical: Platform.OS === 'web' ? 20 : 14,
    backgroundColor: colors.surface,
    borderBottomWidth: 1,
    borderColor: colors.border,
    ...softShadow(colors, 0.05, 6, 2),
  },
  headerSideGroup: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
  },
  headerCenterGroup: {
    alignItems: 'center',
    flexShrink: 0,
  },
  headerIconsRow: Platform.OS === 'web'
    ? { flexDirection: 'row', alignItems: 'center', gap: 8, flexShrink: 0 }
    : { flexDirection: 'row', alignItems: 'center', gap: 8, rowGap: 8, flexWrap: 'wrap', justifyContent: 'flex-end', flexShrink: 1 },
  headerIconsRowLTR: {},
  headerIconsRowRTL: {},
  headerTitleCentered: {
    color: colors.textMain,
    fontSize: Platform.OS === 'web' ? 15 : 13,
    fontWeight: '700',
    fontFamily: FONT_FAMILY,
    lineHeight: Platform.OS === 'web' ? 18 : 16,
  },
  headerSubtitleCentered: {
    color: colors.textMuted,
    fontSize: Platform.OS === 'web' ? 15 : 12,
    fontFamily: FONT_FAMILY,
    lineHeight: Platform.OS === 'web' ? 19 : 15,
    marginTop: 6,
  },
  roleGold: {
    color: colors.accento,
    fontWeight: '700',
    fontFamily: FONT_FAMILY,
  },
  logoutBtn: {
    backgroundColor: colors.border,
    paddingHorizontal: 18,
    paddingVertical: 11,
    borderRadius: 12,
  },
  logoutText: {
    color: colors.textMain,
    fontSize: 16,
  },
  langBtnHeader: {
    backgroundColor: colors.border,
    paddingHorizontal: 15,
    paddingVertical: 10,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.moveBtn,
  },
  notificaBadge: {
    position: 'absolute',
    top: -4,
    right: -4,
    backgroundColor: colors.danger,
    borderRadius: 12,
    minWidth: 20,
    height: 20,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
  },
  notificaBadgeText: {
    color: colors.testoSuStato,
    fontWeight: '700',
    fontSize: 12,
  },
  langTextHeader: {
    color: colors.accento,
    fontSize: 16,
    fontWeight: '700',
  },

  // ---- Navigazione ----
  navBar: {
    flexDirection: 'row',
    backgroundColor: colors.surface,
    borderBottomWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: 12,
    flexWrap: 'wrap',
  },
  navItem: {
    color: colors.textSub,
    fontWeight: '500',
    paddingVertical: 13,
    paddingHorizontal: 12,
    fontSize: 15,
  },
  navActive: {
    color: colors.accento,
    fontWeight: '700',
    borderBottomWidth: 2,
    borderColor: colors.primary,
  },

  // ---- Bottom tab (Android) ----
  bottomTabBar: {
    flexDirection: 'row',
    backgroundColor: colors.surface,
    borderTopWidth: 1,
    borderColor: colors.border,
    paddingTop: 8,
    paddingBottom: 14,
    ...softShadow(colors, 0.08, 8, -2),
  },
  bottomTabItem: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3,
    paddingVertical: 4,
  },
    bottomTabLabel: {
    color: colors.textMuted,
    fontSize: 12,
    fontWeight: '500',
    fontFamily: FONT_FAMILY,
  },
  bottomTabLabelActive: {
    color: colors.accento,
    fontWeight: '700',
  },

  // ---- Card e layout ----
  cardGrid: { gap: 8, marginBottom: 18 },
  cleanCardRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flexWrap: 'wrap',
  },
  cleanCard: {
    flex: 1,
    backgroundColor: colors.surface,
    paddingVertical: 14,
    paddingHorizontal: 16,
    borderRadius: 12,
    borderWidth: 2,
    borderColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    ...softShadow(colors),
  },
  cleanCardText: {
    color: colors.textMain,
    fontSize: 18,
    fontWeight: '700',
    textAlign: 'center',
  },
  bodyContent: {
    padding: 16,
    paddingBottom: 48,
    maxWidth: 820,
    width: '100%',
    alignSelf: 'center',
  },
  sectionTitleRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
    flexWrap: 'wrap',
    gap: 8,
  },
  // Solo WEB: centra sulla pagina il blocco Manutenzione (titolo+bottone, filtro stato, tabella)
  // facendolo restringere alla larghezza naturale della tabella, cosi' filtro e bottone
  // risultano allineati con i bordi della tabella invece di occupare tutta la larghezza.
  manutenzioneWebOuter: {
    width: '100%',
    alignItems: 'center',
  },
  sectionHeaderTitle: {
    color: colors.textMain,
    fontSize: 18,
    fontWeight: '700',
  },
  aulaCard: {
    backgroundColor: colors.surface,
    padding: 14,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.border,
    marginBottom: 8,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 8,
    ...softShadow(colors, 0.05, 6, 2),
  },
  aulaTitle: {
    color: colors.textMain,
    fontSize: 15,
    fontWeight: '700',
  },
  aulaDesc: {
    color: colors.textMuted,
    fontSize: 12,
    marginTop: 2,
  },

  // ---- Impostazioni ----
  settingsCard: {
    backgroundColor: colors.surface,
    padding: 16,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.border,
    marginBottom: 16,
    maxWidth: 720,
    width: '100%',
    ...softShadow(colors, 0.05, 6, 2),
  },
  settingsCardNarrow: { maxWidth: 720 },
  // Solo Web: allarga la card "Gestione Classi" così la griglia sotto usa lo spazio libero
  settingsCardClassiWideWeb: { maxWidth: 800 },
  settingsCardTitle: {
    color: colors.textMain,
    fontSize: 15,
    fontWeight: '700',
    marginBottom: 12,
  },
  notificheGruppoTitolo: {
    color: colors.accento,
    fontSize: 13,
    fontWeight: '700',
    marginTop: 12,
    marginBottom: 6,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  settingsMenuSottotitolo: {
    color: colors.textMuted,
    fontSize: 13,
    marginBottom: 16,
  },
  settingsMenuGroup: {
    marginBottom: 10,
    maxWidth: 720,
    width: '100%',
    alignSelf: isRTL ? 'flex-end' : 'flex-start',
  },
  settingsMenuGroupHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 12,
    paddingVertical: 14,
    paddingHorizontal: 16,
    minHeight: 52,
    ...softShadow(colors, 0.05, 6, 2),
  },
  settingsMenuGroupTitolo: {
    color: colors.accento,
    fontSize: 13,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    textAlign: isRTL ? 'right' : 'left',
  },
  settingsMenuGroupChevron: {
    color: colors.accento,
    fontSize: 20,
    fontWeight: '700',
  },
  settingsMenuGroupContent: {
    marginTop: 10,
  },
  settingsMenuList: Platform.OS === 'web'
    ? { flexDirection: 'row', flexWrap: 'wrap', gap: 12, rowGap: 12, maxWidth: 820, width: '100%', alignSelf: isRTL ? 'flex-end' : 'flex-start' }
    : { gap: 10, maxWidth: 720, width: '100%', alignSelf: isRTL ? 'flex-end' : 'flex-start' },
  settingsMenuItem: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 12,
    paddingVertical: 16,
    paddingHorizontal: 16,
    minHeight: 52,
    ...(Platform.OS === 'web' ? { width: '48.5%' } : {}),
    ...softShadow(colors, 0.05, 6, 2),
  },
  settingsMenuItemLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    flex: 1,
    flexShrink: 1,
    minWidth: 0,
  },
  settingsMenuItemIcon: { fontSize: 20 },
  settingsMenuItemLabel: {
    color: colors.textMain,
    fontSize: 15,
    fontWeight: '600',
    flexShrink: 1,
    textAlign: isRTL ? 'right' : 'left',
  },
  settingsMenuItemChevron: {
    color: colors.accento,
    fontSize: 20,
    fontWeight: '700',
    flexShrink: 0,
    marginLeft: isRTL ? 0 : 8,
    marginRight: isRTL ? 8 : 0,
  },
  resetPanelCard: {
    backgroundColor: colors.surface,
    padding: 16,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.border,
    marginBottom: 8,
    flexDirection: 'column',
    alignItems: 'stretch',
    justifyContent: 'flex-start',
    maxWidth: 720,
    width: '100%',
    ...softShadow(colors, 0.05, 6, 2),
  },
  manualeUploadRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 14,
    borderTopWidth: 1,
  },

  // ---- Tabelle ----
  tableCard: {
    backgroundColor: colors.surface,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: colors.border,
    overflow: 'hidden',
    marginBottom: 16,
  },
  // Wrapper per rendere le tabelle scorrevoli orizzontalmente quando lo spazio non basta
  // (soprattutto su Android/telefoni stretti), così le colonne non vengono più "mangiate".
  tableScrollWrap: {
    width: '100%',
    marginBottom: 16,
  },
  tableCardScrollable: {
    flex: 1,
    marginBottom: 0,
  },
  tableHeaderRow: {
    flexDirection: 'row',
    backgroundColor: colors.surfaceAlt,
    borderBottomWidth: 2,
    borderColor: colors.primary,
  },
  tableHeaderCell: {
    color: colors.textMain,
    fontWeight: '700',
    fontSize: Platform.OS === 'web' ? 14 : 12,
    paddingVertical: 10,
    paddingHorizontal: 8,
    textAlign: isRTL ? 'right' : 'left',
  },
  tableRow: {
    flexDirection: 'row',
    alignItems: 'center',
    borderBottomWidth: 1,
    borderColor: colors.border,
  },
  tableRowAlt: { backgroundColor: colors.altRow },
  tableCell: {
    color: colors.textSub,
    fontSize: Platform.OS === 'web' ? 14 : 12,
    paddingVertical: 10,
    paddingHorizontal: 8,
    textAlign: isRTL ? 'right' : 'left',
  },

  // ---- Profili: schede verticali (Android/iOS) ----
  profiloCardMobile: {
    backgroundColor: colors.surface,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 12,
    marginBottom: 10,
  },
  profiloCardMobileNome: {
    color: colors.textMain,
    fontSize: 16,
    fontWeight: '700',
    marginBottom: 2,
    textAlign: isRTL ? 'right' : 'left',
  },
  profiloCardMobileEmail: {
    color: colors.textMuted,
    fontSize: 12,
    marginBottom: 8,
    textAlign: isRTL ? 'right' : 'left',
  },
  profiloCardMobileRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 6,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  profiloCardMobileLabel: {
    color: colors.textMuted,
    fontSize: 12,
    fontWeight: '600',
  },
  profiloCardMobileValue: {
    color: colors.textSub,
    fontSize: 13,
    flexShrink: 1,
    marginLeft: isRTL ? 0 : 8,
    marginRight: isRTL ? 8 : 0,
    textAlign: isRTL ? 'left' : 'right',
  },

  // ---- Colonne tabella ----
  tableColAula: { flex: 1.3, minWidth: 130 },
  tableColUtente: { flex: 1.1, minWidth: 100 },
  tableColTipo: { flex: 0.9, minWidth: 90 },
  // paddingHorizontal aggiunto: il badge di stato usa alignSelf per attaccarsi a un lato
  // della colonna (destra in RTL, sinistra in LTR) — senza padding qui finiva incollato
  // al bordo esterno della tabella proprio sul lato dove si allinea.
  tableColStato: { flex: 1, minWidth: 80, paddingHorizontal: 8 },
  tableColData: { flex: 0.9, minWidth: 80 },

  // ---- Badge stato ----
  statoBadge: {
    // MODIFICATO: era fisso a 'flex-start' (sempre a sinistra), ma il testo
    // della cella accanto (es. "Aula") si allinea a destra in arabo tramite
    // textAlign — il badge restava comunque incollato a sinistra, dando
    // un effetto di colonne non allineate tra loro nella versione araba.
    alignSelf: isRTL ? 'flex-end' : 'flex-start',
    borderRadius: 6,
    paddingVertical: 3,
    paddingHorizontal: 7,
  },
  statoBadgeText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#F8FAFC',
  },

  // ---- Checkbox ----
  checkboxRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginBottom: 12,
    marginTop: 2,
  },
  checkboxBox: {
    width: 22,
    height: 22,
    borderRadius: 6,
    borderWidth: 2,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surface,
  },
  checkboxBoxChecked: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  checkboxCheckmark: {
    color: colors.primaryText,
    fontSize: 14,
    fontWeight: '700',
  },
  checkboxLabel: {
    color: colors.textMain,
    fontSize: 14,
    fontWeight: '600',
  },
  label: {
    color: colors.textMain,
    fontSize: 14,
    fontWeight: '600',
    marginBottom: 6,
    marginTop: 4,
  },

  // ---- Modale Permessi (Impostazioni Avanzate) – tabella ----
  permTable: {
    backgroundColor: colors.surface,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: colors.border,
    overflow: 'hidden',
    marginTop: 4,
    marginBottom: 8,
  },
  permTableHeaderRow: {
    // MODIFICATO: era sempre 'row' — in arabo le celle sotto (etichetta a
    // destra, interruttore a sinistra) si leggevano al contrario rispetto
    // all'intestazione, che restava nell'ordine italiano.
    flexDirection: isRTL ? 'row-reverse' : 'row',
    backgroundColor: colors.surfaceAlt,
    borderBottomWidth: 2,
    borderColor: colors.primary,
  },
  permTableHeaderCell: {
    color: colors.textMain,
    fontWeight: '700',
    fontSize: Platform.OS === 'web' ? 14 : 12,
    paddingVertical: 10,
    paddingHorizontal: 12,
    textAlign: isRTL ? 'right' : 'left',
  },
  permTableHeaderCellCenter: { textAlign: 'center' },
  permTableCategoriaRow: {
    backgroundColor: colors.surfaceAlt,
    paddingVertical: 7,
    paddingHorizontal: 12,
    borderBottomWidth: 1,
    borderColor: colors.border,
    borderLeftWidth: isRTL ? 0 : 3,
    borderRightWidth: isRTL ? 3 : 0,
    borderLeftColor: colors.primary,
    borderRightColor: colors.primary,
  },
  permTableCategoriaText: {
    color: colors.textMain,
    fontSize: 12,
    fontWeight: '800',
    letterSpacing: 0.6,
    textTransform: 'uppercase',
    textAlign: isRTL ? 'right' : 'left',
  },
  permTableRow: {
    // MODIFICATO: come sopra, la riga va invertita in arabo perché al suo
    // interno il testo è già allineato a destra (vedi permTableCellLabel) —
    // senza invertire anche l'ordine, l'etichetta restava a sinistra mentre
    // il testo dentro era scritto verso destra: risultato disallineato.
    flexDirection: isRTL ? 'row-reverse' : 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderBottomWidth: 1,
    borderColor: colors.border,
  },
  permTableCellLabel: {
    color: colors.textMain,
    fontSize: Platform.OS === 'web' ? 14 : 13,
    textAlign: isRTL ? 'right' : 'left',
  },
  permTableCellToggle: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingLeft: isRTL ? 0 : 10,
    paddingRight: isRTL ? 10 : 0,
  },
  permessoBadgeOverride: {
    backgroundColor: 'transparent',
    borderRadius: 20,
    borderWidth: 1,
    borderColor: colors.primary,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  permessoBadgeOverrideText: {
    color: colors.accento,
    fontSize: 12,
    fontWeight: '700',
  },
  legendaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 16,
    marginBottom: 18,
  },
  legendaItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  legendaDot: {
    width: 8,
    height: 8,
    borderRadius: 6,
  },

  // ---- Fasce orarie ----
  fasceGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 12,
  },
  fasciaChip: {
    backgroundColor: colors.surface,
    paddingVertical: 9,
    paddingHorizontal: 13,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
    alignSelf: 'flex-start',
  },
  fasciaSelected: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  fasciaOccupata: {
    backgroundColor: colors.border,
    opacity: 0.5,
  },
  fasciaPassata: {
    backgroundColor: colors.surfaceAlt,
    opacity: 0.35,
    borderStyle: 'dashed',
  },
  fasciaText: {
    color: colors.textMain,
    fontSize: Platform.OS === 'web' ? 15 : 13,
    textAlign: 'center',
  },
  fasciaTextSelected: {
    color: colors.primaryText,
    fontWeight: '700',
  },
  fasciaTextDisabilitata: {
    color: colors.textMuted,
  },

  // ---- Calendar / Grid giorni ----
  dayGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 20,
    justifyContent: Platform.OS === 'android' ? 'center' : 'flex-start',
  },
  dayButton: {
    width: 44,
    height: 44,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: colors.border,
  },
  dayButtonFree: { backgroundColor: colors.success },
  dayButtonBusy: { backgroundColor: colors.danger },
  dayButtonPast: { backgroundColor: colors.surface, opacity: 0.4 },
  dayButtonPending: { backgroundColor: colors.warning },
  dayButtonText: {
    color: colors.testoSuStato,
    fontWeight: '700',
    fontSize: 14,
  },
  dayButtonTextPast: { color: colors.textMuted },
  dayButtonTextPending: { color: colors.warningText },
  dayLegendDot: {
    width: 10,
    height: 10,
    borderRadius: 6,
  },

  // ---- Modali ----
  modalOverlay: {
    flex: 1,
    backgroundColor: colors.overlay,
    justifyContent: 'center',
    padding: 20,
  },
  modalContentFixed: {
    backgroundColor: colors.bg,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.border,
    maxHeight: '85%',
    padding: 18,
    flexDirection: 'column',
    maxWidth: 500,
    width: '100%',
    alignSelf: 'center',
    ...softShadow(colors, 0.22, 16, 6),
  },
  // Variante più larga, per modali con contenuti tabellari (es. Permessi avanzati)
  modalContentWide: {
    maxWidth: Platform.OS === 'web' ? 560 : 500,
  },
  modalHeaderFixed: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 14,
  },
  modalTitle: {
    color: colors.textMain,
    fontSize: Platform.OS === 'web' ? 18 : 18,
    fontWeight: '700',
    flex: 1,
    // Spazio verso il pulsante di chiusura "✕": in RTL il mirroring nativo lo sposta
    // a sinistra del titolo, quindi il padding va sul lato opposto rispetto a LTR.
    paddingRight: isRTL ? 0 : 8,
    paddingLeft: isRTL ? 8 : 0,
  },
  closeText: {
    color: colors.textMain,
    fontSize: Platform.OS === 'web' ? 19 : 18,
  },
  modalBodyScrollable: {
    flexGrow: 0,
    flexShrink: 1,
  },
  modalFooterFixed: {
    paddingTop: 14,
    borderTopWidth: 1,
    borderColor: colors.border,
    marginTop: 10,
  },

  // ---- Dropdown ----
  dropdownTrigger: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: colors.surfaceAlt,
    borderWidth: 2,
    borderColor: colors.primary,
    borderRadius: 10,
    paddingVertical: 12,
    paddingHorizontal: 14,
    marginBottom: 16,
    ...softShadow(colors, 0.15, 6, 3),
  },
  dropdownTriggerText: {
    color: colors.textMain,
    fontSize: Platform.OS === 'web' ? 14 : 14,
    fontWeight: '600',
  },
  dropdownArrow: {
    color: colors.textMuted,
    fontSize: 12,
  },
  dropdownOptionsList: {
    backgroundColor: colors.surface,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 8,
    maxWidth: 340,
    width: '90%',
    alignSelf: 'center',
  },
  // Overlay per dropdown aperti SOPRA una finestra modale già visibile
  // (es. "Scegli Classe" dentro "Modifica Profilo"). Non è un nuovo Modal
  // nativo: è una View assoluta dentro la modale genitore, così è sempre
  // garantito che appaia sopra e non "dietro" la finestra che la contiene.
  dropdownOverlayInModal: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: colors.overlay,
    justifyContent: 'center',
    padding: 20,
    borderRadius: 16,
    zIndex: 50,
    elevation: 50,
  },
  dropdownOption: {
    paddingVertical: 12,
    paddingHorizontal: 12,
    borderRadius: 8,
  },
  dropdownOptionActive: {
    backgroundColor: colors.primary,
  },
  dropdownOptionText: {
    color: colors.textMain,
    fontSize: Platform.OS === 'web' ? 15 : 15,
  },
  dropdownOptionTextActive: {
    color: colors.primaryText,
    fontWeight: '700',
  },

  // ---- Gestione prenotazioni ----
  gestioneListMeta: {
    color: colors.textMuted,
    fontSize: 12,
  },
  actionRow: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 10,
    flexWrap: 'wrap',
  },
  btnApprove: {
    backgroundColor: colors.success,
    paddingVertical: 8,
    paddingHorizontal: 16,
    borderRadius: 8,
    alignItems: 'center',
    alignSelf: 'flex-start',
  },
  btnReject: {
    backgroundColor: colors.danger,
    paddingVertical: 8,
    paddingHorizontal: 16,
    borderRadius: 8,
    alignItems: 'center',
    alignSelf: 'flex-start',
  },
  btnDelete: {
    backgroundColor: colors.moveBtn,
    paddingVertical: 8,
    paddingHorizontal: 16,
    borderRadius: 8,
    alignItems: 'center',
    alignSelf: 'flex-start',
  },
  btnText: {
    color: '#F8FAFC',
    fontWeight: '700',
    fontSize: 12,
  },

  // ---- Calendario righe ----
  calRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 10,
    paddingVertical: 9,
    paddingHorizontal: 12,
    marginBottom: 7,
  },
  calRowText: {
    color: colors.textSub,
    fontSize: 13,
    flex: 1,
    paddingRight: 8,
  },
  calRowAula: {
    color: colors.textMain,
    fontWeight: '700',
  },
  calRowMia: {
    color: colors.accento,
    fontWeight: '700',
  },
  calRowOccupata: {
    color: colors.textMuted,
    fontWeight: '700',
  },
  calDeleteBtn: {
    backgroundColor: colors.moveBtn,
    width: 27,
    height: 27,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  calDeleteBtnText: {
    color: '#F8FAFC',
    fontSize: 12,
    fontWeight: '700',
  },

  // ---- Storico / Diario ----
  storicoBlocco: {
    backgroundColor: colors.surfaceAlt,
    borderRadius: 10,
    padding: 12,
    marginTop: 4,
    marginBottom: 16,
    gap: 6,
  },
  storicoRiga: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 8,
  },
  storicoLabel: {
    color: colors.textMuted,
    fontSize: 12,
  },
  storicoValore: {
    color: colors.textMain,
    fontSize: 12,
    fontWeight: '600',
  },
  diarioBlocco: { marginTop: 8 },
  diarioVoce: {
    backgroundColor: colors.surfaceAlt,
    borderRadius: 8,
    padding: 10,
    marginBottom: 6,
    gap: 2,
  },
  diarioVoceNonLetta: {
    backgroundColor: colors.surface,
    borderLeftWidth: 4,
    borderLeftColor: colors.primary,
    ...softShadow(colors, 0.12, 4, 2),
  },
  diarioVoceLetta: { opacity: 0.68 },
  diarioVoceHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 8,
  },
  diarioAutore: {
    color: colors.accento,
    fontWeight: '700',
    fontSize: 12,
  },
  diarioAutoreLetta: {
    color: colors.textMuted,
    fontWeight: '600',
  },
  diarioPallino: {
    width: 8,
    height: 8,
    borderRadius: 6,
    backgroundColor: colors.primary,
  },
  diarioTimestamp: {
    color: colors.textMuted,
    fontSize: 12,
  },
  diarioTesto: {
    color: colors.textSub,
    fontSize: 13,
  },
  diarioVuoto: {
    color: colors.textMuted,
    fontSize: 13,
    textAlign: 'center',
    marginVertical: 12,
  },

  // ---- Bottoni piccoli ----
  smallMoveBtn: {
    backgroundColor: colors.moveBtn,
    paddingHorizontal: 9,
    paddingVertical: 9,
    borderRadius: 10,
  },
  smallEditBtn: {
    backgroundColor: colors.border,
    paddingHorizontal: 11,
    paddingVertical: 9,
    borderRadius: 10,
  },
  smallDeleteBtn: {
    backgroundColor: colors.danger,
    paddingHorizontal: 11,
    paddingVertical: 9,
    borderRadius: 10,
  },
  editToggleBtn: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 20,
  },
  editToggleBtnText: {
    color: colors.primaryText,
    fontWeight: '600',
    fontSize: 12,
  },

  // ---- Add button ----
  addButton: {
    backgroundColor: colors.primary,
    paddingHorizontal: 14,
    paddingVertical: 11,
    borderRadius: 10,
  },
  addButtonText: {
    color: colors.primaryText,
    fontWeight: '700',
    fontSize: 14,
  },

  // ---- Tabs ----
  tabButton: {
    paddingHorizontal: 13,
    paddingVertical: 9,
    borderRadius: 10,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  tabButtonActive: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  tabButtonText: {
    color: colors.textMuted,
    fontSize: 14,
  },
  tabButtonTextActive: {
    color: colors.primaryText,
    fontWeight: '700',
  },

  // ---- Filtri (chip) ----
  filterChip: {
    backgroundColor: colors.surface,
    paddingVertical: 6,
    paddingHorizontal: 12,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: colors.border,
    alignSelf: 'flex-start',
  },
  filterChipActive: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  filterChipText: {
    color: colors.textMain,
    fontSize: 12,
    fontWeight: '500',
  },
  filterChipTextActive: {
    color: colors.primaryText,
    fontWeight: '700',
  },

  // ---- Month tabs ----
  monthTabChip: {
    backgroundColor: colors.surfaceAlt,
    borderWidth: 2,
    borderColor: colors.border,
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 10,
    justifyContent: 'center',
  },
  monthTabChipActive: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  monthTabChipText: {
    color: colors.textMain,
    fontSize: 13,
    fontWeight: '600',
  },
  monthTabChipTextActive: {
    color: colors.primaryText,
    fontWeight: '700',
  },

  // ---- Speciali ----
  specialiButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: colors.surfaceAlt,
    borderWidth: 2,
    borderColor: colors.danger,
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 10,
    marginBottom: 16,
    alignSelf: 'flex-start',
  },
  // Solo Android: riga che affianca "Speciali" e il selettore del mese, 50/50
  specialiMeseRowAndroid: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginBottom: 16,
  },
  specialiButtonAndroidHalf: {
    flex: 1,
    justifyContent: 'center',
    marginBottom: 0,
    alignSelf: 'auto',
  },
  dropdownTriggerAndroidHalf: {
    flex: 1,
    marginBottom: 0,
  },
  // Solo WEB: riga che affianca "Speciali" e il selettore del mese, restringendo
  // quest'ultimo alla sua larghezza naturale invece di occupare tutta la riga.
  specialiMeseRowWeb: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginBottom: 16,
    flexWrap: 'wrap',
  },
  specialiButtonWebRow: {
    marginBottom: 0,
  },
  dropdownTriggerWebRow: {
    marginBottom: 0,
    flexGrow: 0,
    flexShrink: 0,
    minWidth: 200,
  },
  specialiButtonText: {
    color: colors.danger,
    fontWeight: '700',
    fontSize: 13,
  },
  specialiButtonBadge: {
    backgroundColor: colors.danger,
    borderRadius: 10,
    minWidth: 20,
    height: 20,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 5,
  },
  specialiButtonBadgeText: {
    color: colors.testoSuStato,
    fontWeight: '700',
    fontSize: 12,
  },

  // ---- Link "Indietro" ----
  backLinkRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 16,
    alignSelf: 'flex-start',
  },
  backLinkText: {
    color: colors.accento,
    fontWeight: '700',
    fontSize: 14,
  },

  // ---- Esportazione / Excel ----
  excelTable: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 10,
    overflow: 'hidden',
  },
  excelRowHeader: {
    flexDirection: 'row',
    backgroundColor: colors.border,
    borderBottomWidth: 1,
    borderColor: colors.moveBtn,
  },
  excelCellHeader: {
    color: colors.textMain,
    fontWeight: '700',
    padding: 10,
    fontSize: 14,
    textAlign: 'center',
  },
  excelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    borderBottomWidth: 1,
    borderColor: colors.surface,
  },
  excelRowEven: { backgroundColor: colors.bg },
  excelRowOdd: { backgroundColor: colors.altRow },
  excelCell: {
    color: colors.textSub,
    padding: 10,
    fontSize: 14,
    textAlign: 'center',
  },
  excelDeleteBtn: {
    backgroundColor: colors.danger,
    padding: 7,
    borderRadius: 8,
    alignItems: 'center',
    margin: 4,
  },
  excelDeleteText: {
    color: colors.testoSuStato,
    fontSize: 12,
    fontWeight: '700',
  },

  // ---- Tabella utenti compatta (solo Android, sezione Impostazioni > Blocca) ----
  compactHintText: {
    color: colors.textMuted,
    fontSize: 12,
    fontStyle: 'italic',
    marginBottom: 8,
  },
  compactUserRow: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 10,
    gap: 10,
  },
  compactUserName: {
    color: colors.textMain,
    fontWeight: '700',
    fontSize: 14,
  },
  compactUserEmail: {
    color: colors.textSub,
    fontSize: 12,
    marginTop: 2,
  },
  compactUserExpandIcon: {
    color: colors.textMuted,
    fontSize: 12,
  },
  compactUserDetails: {
    paddingHorizontal: 10,
    paddingBottom: 12,
  },
  compactUserDetailRow: {
    color: colors.textSub,
    fontSize: 13,
  },

  // ---- Date picker ----
  datePickerButton: {
    backgroundColor: colors.surface,
    padding: 13,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.border,
    marginBottom: 12,
  },
  datePickerButtonText: {
    color: colors.accento,
    fontSize: 15,
  },

  // ---- Campi dinamici (partecipanti) ----
  dynamicFieldRow: {
    flexDirection: 'row',
    gap: 8,
    alignItems: 'center',
    marginBottom: 10,
  },
  removeFieldBtn: {
    backgroundColor: colors.danger,
    width: 36,
    height: 36,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  addFieldBtn: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderStyle: 'dashed',
    padding: 11,
    borderRadius: 10,
    alignItems: 'center',
    marginBottom: 12,
  },
  addFieldBtnText: {
    color: colors.accento,
    fontSize: 13,
    fontWeight: '700',
  },

  // ---- Ripetizione ----
  ripetizioneRiepilogo: {
    color: colors.textMuted,
    fontSize: 12,
    marginTop: 6,
    fontStyle: 'italic',
  },
  avvisoSpeciale: {
    backgroundColor: 'rgba(220,38,38,0.12)',
    borderWidth: 1,
    borderColor: colors.danger,
    borderRadius: 8,
    padding: 10,
    marginTop: 8,
  },
  avvisoSpecialeTesto: {
    color: colors.danger,
    fontSize: 12,
    fontWeight: '600',
  },

  // ---- Testi informativi ----
  infoText: {
    color: colors.textSub,
    fontSize: Platform.OS === 'web' ? 15 : 13,
    marginTop: 2,
  },
  infoTextSmall: {
    color: colors.textMuted,
    fontSize: 12,
  },
  blockedText: {
    color: colors.danger,
    textAlign: 'center',
    marginBottom: 12,
    fontSize: 15,
  },

  // ---- Download Android banner ----

  // ---- App name ----
  appName: {
    color: colors.accento,
    fontSize: 16,
    fontWeight: '700',
    textAlign: 'center',
    marginTop: 6,
    marginBottom: 20,
    letterSpacing: 0.5,
  },
  appNameSmall: {
    color: colors.accento,
    fontSize: Platform.OS === 'web' ? 17 : 12,
    fontWeight: '700',
    letterSpacing: 0.5,
    fontFamily: FONT_FAMILY,
    marginTop: Platform.OS === 'web' ? 5 : 3,
    textAlign: 'center',
  },

  // ---- Verifica email ----
  verifyTitle: {
    color: colors.textMain,
    fontSize: 18,
    fontWeight: '700',
    textAlign: 'center',
    marginBottom: 12,
  },
  verifyText: {
    color: colors.textMuted,
    fontSize: 14,
    textAlign: 'center',
    marginBottom: 24,
    lineHeight: 20,
  },

  // ---- Utenti ----
  utentiColNome: { flex: 1, minWidth: 130 },
  utentiColEmail: { flex: 2.3, minWidth: 200 },
  utentiColStato: { flex: 1.1, minWidth: 130 },
  utentiAzioneRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 10,
    marginTop: 4,
  },
  utentiAzioneBtn: {
    backgroundColor: colors.border,
    paddingHorizontal: 16,
    paddingVertical: 11,
    borderRadius: 10,
  },
  utentiAzioneBtnText: {
    fontSize: 14,
    fontWeight: '700',
  },
  utentiAzioneDeleteBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: colors.danger,
    alignItems: 'center',
    justifyContent: 'center',
  },
  utentiAzioneDeleteBtnText: {
    color: colors.testoSuStato,
    fontSize: 18,
    fontWeight: '700',
    lineHeight: 20,
  },

  // ---- Riga tra due elementi (rowBetween) ----
  rowBetween: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: colors.surface,
    padding: 10,
    borderRadius: 10,
    marginBottom: 6,
    flexWrap: 'wrap',
    gap: 8,
  },

  // ---- Form row ----
  formRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 16,
    flexWrap: 'wrap',
    alignItems: 'center',
  },

  // ---- Griglia schede Classi (Impostazioni > Classi) ----
  classiGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    marginTop: 8,
  },
  classeCard: {
    backgroundColor: colors.surface,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.border,
    paddingVertical: 10,
    paddingHorizontal: 12,
    minWidth: 92,
    alignItems: 'center',
    gap: 8,
  },
  classeCardNome: {
    color: colors.textMain,
    fontSize: 15,
    fontWeight: '700',
  },
  classeCardAzioni: {
    flexDirection: 'row',
    gap: 6,
  },
  classeCardBtnModifica: {
    backgroundColor: colors.surfaceAlt,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
  },
  classeCardBtnModificaText: {
    color: colors.textMain,
    fontSize: 12,
    fontWeight: '700',
  },
  classeCardBtnRimuovi: {
    backgroundColor: colors.danger,
    width: 26,
    height: 26,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
  },
  classeCardBtnRimuoviText: {
    color: colors.testoSuStato,
    fontSize: 13,
    fontWeight: '700',
  },
});

export const qrStyles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.6)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  box: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 24,
    width: 320,
    alignItems: 'center',
  },
  title: {
    fontSize: 16,
    fontWeight: '700',
    marginBottom: 16,
    textAlign: 'center',
    color: '#1a1a1a',
  },
  choiceBtn: {
    backgroundColor: '#f0f0f0',
    borderRadius: 10,
    paddingVertical: 14,
    paddingHorizontal: 20,
    width: '100%',
    alignItems: 'center',
    marginBottom: 10,
  },
  choiceBtnText: {
    fontSize: 15,
    fontWeight: '600',
    color: '#1a1a1a',
  },
  closeBtn: {
    marginTop: 8,
    paddingVertical: 8,
  },
  closeBtnText: {
    color: '#888',
    fontSize: 14,
  },
  qrImage: {
    width: 260,
    height: 260,
    marginBottom: 12,
  },
  hint: {
    fontSize: 12,
    color: '#888',
    textAlign: 'center',
    marginBottom: 8,
  },
});