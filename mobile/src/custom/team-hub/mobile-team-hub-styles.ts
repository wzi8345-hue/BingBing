import { themedStyleSheet } from '../../theme/themed-styles'

export const mobileTeamHubStyles = themedStyleSheet((colors) => ({
  banner: {
    marginHorizontal: 14,
    marginTop: 8,
    marginBottom: 4,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: 'rgba(245, 158, 11, 0.4)',
    backgroundColor: colors.bgPanel,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between'
  },
  bannerLeft: { flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1 },
  bannerIcon: {
    width: 30,
    height: 30,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(245, 158, 11, 0.14)'
  },
  bannerTextWrap: { flex: 1 },
  bannerTitle: { fontSize: 13.5, fontWeight: '700', color: colors.textPrimary },
  bannerSub: { fontSize: 11.5, color: colors.textMuted, marginTop: 1 },
  bannerRight: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  badge: {
    backgroundColor: '#d97706',
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 2
  },
  badgeText: { fontSize: 10.5, fontWeight: '700', color: '#ffffff' },
  iconColor: { color: colors.textPrimary },
  mutedIcon: { color: colors.textMuted },
  modalSafe: { flex: 1, backgroundColor: colors.bgBase },
  modalBody: { flex: 1 },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingVertical: 11,
    borderBottomWidth: 1,
    borderBottomColor: colors.separator,
    backgroundColor: colors.bgPanel
  },
  headerTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  modalTitle: { fontSize: 16, fontWeight: '700', color: colors.textPrimary },
  headerActions: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  iconBtn: { padding: 4 },
  navTabs: {
    flexDirection: 'row',
    gap: 8,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: colors.separator
  },
  navTab: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: colors.bgPanel
  },
  navTabActive: {
    borderWidth: 1,
    borderColor: '#f59e0b',
    backgroundColor: 'rgba(245, 158, 11, 0.12)'
  },
  navTabText: { fontSize: 12.5, fontWeight: '600', color: colors.textSecondary },
  navTabTextActive: { color: '#f59e0b' },
  noticeBar: {
    marginHorizontal: 14,
    marginTop: 8,
    borderRadius: 8,
    backgroundColor: 'rgba(245, 158, 11, 0.14)',
    paddingHorizontal: 10,
    paddingVertical: 7
  },
  noticeText: { fontSize: 12, color: '#f59e0b', fontWeight: '600' },
  listScroll: { flex: 1 },
  listContent: { padding: 14, gap: 10 },
  projStrip: { gap: 8, paddingBottom: 4 },
  projChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: colors.bgPanel,
    borderWidth: 1,
    borderColor: colors.borderSubtle
  },
  projChipActive: { borderColor: '#f59e0b', backgroundColor: 'rgba(245, 158, 11, 0.12)' },
  projChipText: { fontSize: 12, color: colors.textSecondary, fontWeight: '500' },
  projChipTextActive: { color: '#f59e0b', fontWeight: '700' },
  taskCard: {
    backgroundColor: colors.bgPanel,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    padding: 12,
    gap: 6
  },
  taskTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  taskName: { fontSize: 14, fontWeight: '700', color: colors.textPrimary, flex: 1 },
  taskStatus: { fontSize: 11, fontWeight: '600', color: '#f59e0b' },
  taskSub: { fontSize: 12.5, color: colors.textSecondary, lineHeight: 18 },
  taskProject: { fontSize: 11, color: '#f59e0b', fontWeight: '600' },
  emptyCard: { backgroundColor: colors.bgPanel, borderRadius: 12, padding: 16 },
  emptyText: { fontSize: 13, color: colors.textMuted },
  mergeBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: '#059669',
    borderRadius: 8,
    paddingVertical: 9,
    marginTop: 4
  },
  mergeBtnText: { fontSize: 12.5, fontWeight: '700', color: '#ffffff' }
}))

export const mobileTeamHubDetailStyles = themedStyleSheet((colors) => ({
  container: { flex: 1, backgroundColor: colors.bgBase },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: colors.separator,
    backgroundColor: colors.bgPanel
  },
  backBtn: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingVertical: 4 },
  backText: { fontSize: 13, fontWeight: '600', color: colors.textPrimary },
  titleBox: { flex: 1 },
  title: { fontSize: 15, fontWeight: '700', color: colors.textPrimary },
  subtitle: { fontSize: 11, color: colors.textMuted, marginTop: 1 },
  iconColor: { color: colors.textPrimary },
  mutedIcon: { color: colors.textMuted },
  agentStrip: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: colors.separator
  },
  agentPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 999,
    backgroundColor: colors.bgPanel
  },
  agentDot: { width: 7, height: 7, borderRadius: 4 },
  agentLabel: { fontSize: 11.5, fontWeight: '600', color: colors.textPrimary },
  agentState: { fontSize: 10.5, color: colors.textMuted },
  tabRow: {
    flexDirection: 'row',
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: colors.separator
  },
  tabBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    backgroundColor: colors.bgPanel
  },
  tabBtnActive: { borderWidth: 1, borderColor: '#f59e0b' },
  tabText: { fontSize: 12, fontWeight: '500', color: colors.textSecondary },
  tabTextActive: { color: '#f59e0b', fontWeight: '700' },
  scroll: { flex: 1 },
  scrollContent: { padding: 12, gap: 12 },
  turnWrap: { gap: 8 },
  userBubble: {
    alignSelf: 'flex-end',
    maxWidth: '88%',
    backgroundColor: colors.bgRaised,
    borderRadius: 12,
    padding: 10
  },
  userText: { fontSize: 13, color: colors.textPrimary, lineHeight: 19, marginTop: 3 },
  kiroCard: {
    backgroundColor: colors.bgPanel,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    padding: 12,
    gap: 6
  },
  kiroHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  kiroName: { fontSize: 12.5, fontWeight: '700', color: '#f59e0b' },
  metaText: { fontSize: 10.5, color: colors.textMuted },
  kiroBody: { fontSize: 13, color: colors.textPrimary, lineHeight: 20 },
  docBody: { fontSize: 12, color: colors.textSecondary, lineHeight: 18 },
  emptyCard: { backgroundColor: colors.bgPanel, borderRadius: 12, padding: 14 },
  emptyText: { fontSize: 13, color: colors.textMuted, lineHeight: 19 },
  gateCard: {
    backgroundColor: colors.bgPanel,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: 'rgba(245, 158, 11, 0.45)',
    padding: 12,
    gap: 8
  },
  gateTitle: { fontSize: 12.5, fontWeight: '700', color: '#f59e0b' },
  gateBtns: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  approveBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#d97706',
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 8
  },
  approveBtnText: { fontSize: 12.5, fontWeight: '700', color: '#ffffff' },
  rejectBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: colors.bgRaised,
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 8
  },
  rejectBtnText: { fontSize: 12.5, fontWeight: '600', color: colors.textPrimary },
  composer: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderTopWidth: 1,
    borderTopColor: colors.separator,
    backgroundColor: colors.bgPanel
  },
  input: {
    flex: 1,
    minHeight: 38,
    maxHeight: 110,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    backgroundColor: colors.bgBase,
    paddingHorizontal: 10,
    paddingVertical: 8,
    fontSize: 13.5,
    color: colors.textPrimary
  },
  sendBtn: {
    width: 38,
    height: 38,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#d97706'
  },
  sendBtnDisabled: { opacity: 0.45 }
}))
