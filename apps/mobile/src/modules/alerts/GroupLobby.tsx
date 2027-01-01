import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { ActivityIndicator, Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useStrings, useTheme } from '../../settings/preferences';
import { textStyles } from '../../theme/typography';
import { fill } from '../hike/format';
import { PanelButton } from '../hike/ui/parts';
import { memberList } from './groupHike';
import { groupSession, useGroupSession } from './groupHikeService';
import { MAX_MEMBERS } from './groupMessage';
import type { GroupSessionError } from './groupSession';
import { initials } from './memberState';
import { QrCode } from './QrCode';
import strings from './strings';

type Strings = (typeof strings)['en'];

function errorMessage(s: Strings, error: GroupSessionError): { title: string; body: string } {
  switch (error) {
    case 'timeout':
      return { title: s.joinLate, body: s.joinLateBody };
    case 'full':
      return { title: s.joinFullTitle, body: fill(s.groupErrorFull, { count: String(MAX_MEMBERS) }) };
    case 'permission':
      return { title: s.groupTitle, body: s.groupErrorPermission };
    case 'unavailable':
      return { title: s.groupTitle, body: s.groupErrorUnavailable };
    case 'bad-code':
      return { title: s.groupTitle, body: s.groupErrorBadCode };
    case 'radio':
    default:
      return { title: s.groupTitle, body: s.groupErrorRadio };
  }
}

/**
 * The Group Hike gathering & joining lobby (Phase 2):
 * - Leader mode (pre-Hike or reopened via "Add someone" mid-Hike): shows the QR code (v2,
 *   carrying Destination + Trail), who has joined in real time with arrival notices, open
 *   placeholder spots, and Start Hike (which works from the first second; late arrivals can
 *   still join afterward).
 * - Joiner mode: shows step-by-step linking progress (Code read -> Looking -> Linking),
 *   a 20 s timeout with Try again / Solo fallback, clear "Group is full", or "You're in
 *   <Leader>'s group" with a Trail match check and Start Hike.
 */
export function GroupLobby({
  visible,
  role,
  destinationName,
  trailName,
  hikeRunning,
  trailMatches,
  missingDestinationName,
  onStartHike,
  onStartSoloInstead,
  onClose,
}: {
  visible: boolean;
  role: 'leader' | 'member';
  destinationName: string;
  trailName: string;
  /** True when the leader reopened the QR lobby mid-Hike via "Add someone". */
  hikeRunning: boolean;
  /** Joiner: true when QR v2 matched our Trail, false/null when v1 (unverified). */
  trailMatches: boolean | null;
  /** Joiner: set when the QR's Destination Pack isn't downloaded on this phone. */
  missingDestinationName: string | null;
  onStartHike: () => void;
  onStartSoloInstead: () => void;
  onClose: () => void;
}) {
  const s = useStrings(strings);
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const view = useGroupSession();

  if (!visible) return null;

  const { group, qr, busy, error, lastJoined } = view;
  const rows = group ? memberList(group) : [];
  const leaderRow = rows.find((m) => m.isLeader) ?? null;
  const count = rows.length;
  const isLeader = role === 'leader';
  const isJoined = !isLeader && group?.status === 'joined';
  const isLinking = !isLeader && !error && (busy || group?.status === 'joining');
  const subtitle = `${trailName} · ${destinationName}`;

  const headerTitle = isLeader
    ? s.lobbyTitle
    : isJoined && leaderRow
      ? fill(s.lobbyIn, { name: leaderRow.name })
      : s.joinGroupTitle;

  const emptySlots = isLeader ? Math.max(0, 4 - count) : 0;

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.root}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={s.close}
          style={[styles.scrim, { backgroundColor: colors.scrim }]}
          onPress={onClose}
        />

        <View
          style={[
            styles.sheet,
            {
              backgroundColor: colors.surface,
              borderTopColor: colors.line,
              paddingBottom: Math.max(insets.bottom, 16) + 6,
            },
          ]}
        >
          <View style={[styles.handle, { backgroundColor: colors.line }]} />

          <View style={styles.header}>
            <View style={[styles.headerIcon, { backgroundColor: colors.tint }]}>
              <MaterialCommunityIcons name="account-group" size={22} color={colors.onTint} />
            </View>
            <View style={styles.grow}>
              <Text accessibilityRole="header" numberOfLines={1} style={[textStyles.heading, { color: colors.ink }]}>
                {headerTitle}
              </Text>
              <Text numberOfLines={1} style={[textStyles.label, { color: colors.muted }]}>
                {subtitle}
              </Text>
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={s.close}
              onPress={onClose}
              style={({ pressed }) => [
                styles.closeBtn,
                { backgroundColor: colors.page, borderColor: colors.line, opacity: pressed ? 0.75 : 1 },
              ]}
            >
              <MaterialCommunityIcons name="close" size={20} color={colors.ink} />
            </Pressable>
          </View>

          <ScrollView contentContainerStyle={styles.body}>
            {isLeader ? (
              <>
                {error ? (
                  <View style={[styles.warnBox, { backgroundColor: colors.butter }]}>
                    <MaterialCommunityIcons name="alert-outline" size={22} color={colors.onButter} />
                    <View style={styles.grow}>
                      <Text style={[textStyles.bodyStrong, { color: colors.onButter }]}>
                        {errorMessage(s, error).title}
                      </Text>
                      <Text style={[textStyles.label, { color: colors.onButter }]}>
                        {errorMessage(s, error).body}
                      </Text>
                    </View>
                  </View>
                ) : qr ? (
                  <View style={styles.qrBlock}>
                    <QrCode text={qr} size={216} accessibilityLabel={s.lobbyScan} />
                    <Text style={[textStyles.bodyStrong, { color: colors.ink }]}>{s.lobbyScan}</Text>
                  </View>
                ) : (
                  <View style={styles.loadingBlock}>
                    <ActivityIndicator size="large" color={colors.primary} />
                    <Text style={[textStyles.body, { color: colors.muted }]}>{s.groupStarting}</Text>
                  </View>
                )}

                <View style={[styles.hereCard, { backgroundColor: colors.page, borderColor: colors.line }]}>
                  <View style={styles.hereHeader}>
                    <Text style={[textStyles.bodyStrong, { color: colors.ink }]}>
                      {count <= 1 ? s.lobbyAlone : fill(s.lobbyCount, { count: String(count) })}
                    </Text>
                    {lastJoined ? (
                      <View style={[styles.joinedPill, { backgroundColor: colors.tint }]}>
                        <MaterialCommunityIcons name="check" size={14} color={colors.onTint} />
                        <Text style={[textStyles.labelStrong, { color: colors.onTint }]}>
                          {fill(s.lobbyJoined, { name: lastJoined.name })}
                        </Text>
                      </View>
                    ) : null}
                  </View>

                  <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.avatars}>
                    {rows.map((member) => (
                      <View key={member.id} style={styles.avatarCol}>
                        <View style={[styles.avatar, { backgroundColor: colors.primary }]}>
                          <Text style={[textStyles.bodyStrong, { color: colors.onPrimary }]}>
                            {initials(member.name)}
                          </Text>
                        </View>
                        <Text numberOfLines={1} style={[textStyles.label, { color: colors.ink }]}>
                          {member.name}
                        </Text>
                      </View>
                    ))}
                    {Array.from({ length: emptySlots }, (_, index) => (
                      <View key={`slot-${index}`} style={styles.avatarCol}>
                        <View style={[styles.emptySlot, { borderColor: colors.line }]} />
                      </View>
                    ))}
                  </ScrollView>
                </View>
              </>
            ) : error ? (
              <View style={[styles.warnBox, { backgroundColor: colors.butter }]}>
                <MaterialCommunityIcons
                  name={error === 'full' ? 'account-group' : 'map-marker-off-outline'}
                  size={24}
                  color={colors.onButter}
                />
                <View style={styles.grow}>
                  <Text style={[textStyles.bodyStrong, { color: colors.onButter }]}>
                    {errorMessage(s, error).title}
                  </Text>
                  <Text style={[textStyles.body, { color: colors.onButter }]}>
                    {errorMessage(s, error).body}
                  </Text>
                </View>
              </View>
            ) : isLinking ? (
              <View style={styles.steps}>
                <StepRow state="done" label={s.joinCodeRead} />
                <StepRow state="active" label={s.groupJoining} />
                <StepRow state="pending" label={s.joinLinking} />
              </View>
            ) : isJoined ? (
              <>
                {missingDestinationName ? (
                  <View style={[styles.warnBox, { backgroundColor: colors.butter }]}>
                    <MaterialCommunityIcons name="alert-outline" size={22} color={colors.onButter} />
                    <Text style={[textStyles.labelStrong, styles.grow, { color: colors.onButter }]}>
                      {fill(s.lobbyPackMissing, { destination: missingDestinationName })}
                    </Text>
                  </View>
                ) : (
                  <View style={[styles.matchRow, { backgroundColor: colors.tint }]}>
                    <MaterialCommunityIcons
                      name={trailMatches ? 'check-circle' : 'information-outline'}
                      size={20}
                      color={colors.onTint}
                    />
                    <Text style={[textStyles.labelStrong, styles.grow, { color: colors.onTint }]}>
                      {trailMatches ? s.lobbyTrailOk : s.lobbyTrailCheck}
                    </Text>
                  </View>
                )}

                <View style={[styles.hereCard, { backgroundColor: colors.page, borderColor: colors.line }]}>
                  <Text style={[textStyles.bodyStrong, { color: colors.ink }]}>
                    {fill(s.lobbyCount, { count: String(count) })}
                  </Text>
                  <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.avatars}>
                    {rows.map((member) => (
                      <View key={member.id} style={styles.avatarCol}>
                        <View style={[styles.avatar, { backgroundColor: colors.primary }]}>
                          <Text style={[textStyles.bodyStrong, { color: colors.onPrimary }]}>
                            {initials(member.name)}
                          </Text>
                        </View>
                        <Text numberOfLines={1} style={[textStyles.label, { color: colors.ink }]}>
                          {member.name}
                        </Text>
                        {member.isLeader ? (
                          <Text style={[textStyles.label, styles.leaderTag, { color: colors.muted }]}>
                            {s.leaderBadge}
                          </Text>
                        ) : null}
                      </View>
                    ))}
                  </ScrollView>
                </View>
              </>
            ) : null}
          </ScrollView>

          <View style={styles.footer}>
            {isLeader ? (
              error ? (
                <>
                  {error !== 'unavailable' ? (
                    <PanelButton
                      label={s.groupTryAgain}
                      icon="refresh"
                      onPress={() => void groupSession.retry()}
                    />
                  ) : null}
                  {!hikeRunning ? (
                    <PanelButton label={s.joinSolo} kind="tint" onPress={onStartSoloInstead} />
                  ) : null}
                </>
              ) : hikeRunning ? (
                <PanelButton label={s.close} kind="tint" onPress={onClose} />
              ) : (
                <>
                  <PanelButton label={s.lobbyStartHike} icon="hiking" large onPress={onStartHike} />
                  <Text style={[textStyles.label, styles.center, { color: colors.muted }]}>
                    {s.lobbyLate}
                  </Text>
                </>
              )
            ) : error ? (
              <>
                {error !== 'full' && error !== 'unavailable' && error !== 'bad-code' ? (
                  <PanelButton
                    label={s.groupTryAgain}
                    icon="refresh"
                    onPress={() => void groupSession.retry()}
                  />
                ) : null}
                <PanelButton label={s.joinSolo} kind="tint" onPress={onStartSoloInstead} />
              </>
            ) : isLinking ? (
              <PanelButton label={s.cancel} kind="tint" onPress={onClose} />
            ) : isJoined ? (
              <PanelButton
                label={s.lobbyStartHike}
                icon="hiking"
                large
                disabled={missingDestinationName !== null}
                onPress={onStartHike}
              />
            ) : null}
          </View>
        </View>
      </View>
    </Modal>
  );
}

function StepRow({ state, label }: { state: 'done' | 'active' | 'pending'; label: string }) {
  const { colors } = useTheme();
  return (
    <View style={styles.stepRow}>
      {state === 'done' ? (
        <MaterialCommunityIcons name="check-circle" size={22} color={colors.primary} />
      ) : state === 'active' ? (
        <ActivityIndicator size="small" color={colors.primary} />
      ) : (
        <MaterialCommunityIcons name="radiobox-blank" size={22} color={colors.line} />
      )}
      <Text
        style={[
          state === 'pending' ? textStyles.body : textStyles.bodyStrong,
          { color: state === 'pending' ? colors.muted : colors.ink },
        ]}
      >
        {label}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  scrim: {
    ...StyleSheet.absoluteFill,
  },
  sheet: {
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    borderTopWidth: StyleSheet.hairlineWidth,
    maxHeight: '86%',
    paddingHorizontal: 16,
    paddingTop: 10,
    gap: 12,
  },
  handle: {
    alignSelf: 'center',
    width: 40,
    height: 5,
    borderRadius: 3,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  headerIcon: {
    width: 42,
    height: 42,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  grow: {
    flex: 1,
  },
  closeBtn: {
    width: 40,
    height: 40,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  body: {
    gap: 14,
    paddingBottom: 6,
  },
  qrBlock: {
    alignItems: 'center',
    gap: 8,
  },
  loadingBlock: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 48,
    gap: 12,
  },
  hereCard: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 12,
    gap: 10,
  },
  hereHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  joinedPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
  },
  avatars: {
    gap: 14,
  },
  avatarCol: {
    alignItems: 'center',
    gap: 4,
    width: 60,
  },
  avatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptySlot: {
    width: 44,
    height: 44,
    borderRadius: 22,
    borderWidth: 1.5,
    borderStyle: 'dashed',
  },
  leaderTag: {
    fontSize: 11,
    lineHeight: 13,
  },
  warnBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    padding: 14,
    borderRadius: 14,
  },
  matchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 12,
  },
  steps: {
    gap: 14,
    paddingVertical: 12,
    paddingHorizontal: 4,
  },
  stepRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  footer: {
    gap: 8,
    paddingTop: 4,
  },
  center: {
    textAlign: 'center',
  },
});
