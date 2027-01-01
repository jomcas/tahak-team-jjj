import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import offlineStrings from '../../../i18n/offline.strings';
import { useStrings, useTheme } from '../../../settings/preferences';
import { AirplaneCard } from '../../../shell/offline';
import { textStyles } from '../../../theme/typography';
import { initials } from '../../alerts';
import { fill } from '../format';
import strings from '../strings';
import { preHikeFieldPlan } from './hikeModeHelpers';

/** The longest name a Group Hike carries (alerts/groupMessage.ts MAX_NAME_LENGTH). */
const MEMBER_NAME_MAX = 40;

/**
 * Group Hike setup inside TrailPickerCard:
 * - Remembered name collapses to one quiet row ("You'll show as Ben · Edit") plus a calm one-line
 *   explanation of what Group Hike gives offline.
 * - First time (or while editing), the text input replaces the explanation.
 * - Airplane mode shows an amber notice with Open settings without disabling Lead or Join.
 * - Tapping Lead or Join with an empty name moves focus to the name field instead of showing
 *   greyed-out dead buttons.
 */
export function GroupEntry({
  memberName,
  onMemberNameChange,
  airplane,
  destinationLocked,
  disabled,
  onLeadGroup,
  onJoinGroup,
}: {
  memberName: string;
  onMemberNameChange: (name: string) => void;
  airplane: boolean;
  destinationLocked: boolean;
  disabled: boolean;
  onLeadGroup: () => void;
  onJoinGroup: () => void;
}) {
  const s = useStrings(strings);
  const off = useStrings(offlineStrings);
  const { colors } = useTheme();
  const [editingName, setEditingName] = useState(false);
  const [nameError, setNameError] = useState(false);
  const inputRef = useRef<TextInput>(null);

  const plan = preHikeFieldPlan({
    mode: 'group',
    memberName,
    editingName,
    airplane,
    destinationLocked,
  });

  const requireNameThen = (action: () => void) => {
    if (disabled) return;
    if (!memberName.trim()) {
      setNameError(true);
      setEditingName(true);
      requestAnimationFrame(() => inputRef.current?.focus());
      return;
    }
    setNameError(false);
    setEditingName(false);
    action();
  };

  return (
    <View style={styles.wrap}>
      {plan.showAirplaneNotice ? (
        <AirplaneCard title={off.groupTitle} detail={off.groupBody} />
      ) : null}

      {plan.showGroupGives ? (
        <Text style={[textStyles.label, { color: colors.muted }]}>{s.groupGives}</Text>
      ) : null}

      {plan.showSavedNameRow ? (
        <View style={[styles.savedRow, { backgroundColor: colors.page, borderColor: colors.line }]}>
          <View style={[styles.avatar, { backgroundColor: colors.primary }]}>
            <Text style={[textStyles.labelStrong, { color: colors.onPrimary }]}>
              {initials(memberName)}
            </Text>
          </View>
          <Text numberOfLines={1} style={[textStyles.labelStrong, styles.grow, { color: colors.ink }]}>
            {fill(s.groupNameAs, { name: memberName.trim() })}
          </Text>
          <Pressable
            accessibilityRole="button"
            onPress={() => {
              setEditingName(true);
              requestAnimationFrame(() => inputRef.current?.focus());
            }}
            hitSlop={8}
            style={({ pressed }) => [styles.editBtn, { opacity: pressed ? 0.7 : 1 }]}
          >
            <Text style={[textStyles.labelStrong, { color: colors.primary }]}>{s.groupNameEdit}</Text>
          </Pressable>
        </View>
      ) : null}

      {plan.showNameInput ? (
        <View style={styles.nameField}>
          <Text style={[textStyles.labelStrong, { color: colors.ink }]}>{s.memberNameLabel}</Text>
          <TextInput
            ref={inputRef}
            accessibilityLabel={s.memberNameLabel}
            accessibilityHint={memberName.trim() ? undefined : s.memberNameNeeded}
            value={memberName}
            onChangeText={(value) => {
              onMemberNameChange(value);
              if (nameError && value.trim()) setNameError(false);
            }}
            onSubmitEditing={() => {
              if (memberName.trim()) setEditingName(false);
            }}
            placeholder={s.memberNamePlaceholder}
            placeholderTextColor={colors.muted}
            maxLength={MEMBER_NAME_MAX}
            autoCapitalize="words"
            autoCorrect={false}
            returnKeyType="done"
            style={[
              textStyles.body,
              styles.input,
              {
                color: colors.ink,
                borderColor: nameError ? colors.primary : colors.line,
                backgroundColor: colors.page,
              },
            ]}
          />
          {nameError ? (
            <Text accessibilityLiveRegion="polite" style={[textStyles.label, { color: colors.onButter }]}>
              {s.memberNameNeeded}
            </Text>
          ) : null}
        </View>
      ) : null}

      <View style={styles.actions}>
        <Pressable
          accessibilityRole="button"
          accessibilityHint={s.startGroupHikeHint}
          accessibilityState={{ disabled }}
          disabled={disabled}
          onPress={() => requireNameThen(onLeadGroup)}
          style={({ pressed }) => [
            styles.actionCard,
            {
              backgroundColor: colors.primary,
              borderColor: colors.primary,
              opacity: disabled ? 0.45 : pressed ? 0.85 : 1,
            },
          ]}
        >
          <MaterialCommunityIcons name="qrcode" size={26} color={colors.onPrimary} />
          <Text numberOfLines={1} style={[textStyles.bodyStrong, { color: colors.onPrimary }]}>
            {s.leadGroup}
          </Text>
          <Text numberOfLines={2} style={[textStyles.label, styles.centerText, { color: colors.onPrimary }]}>
            {s.leadGroupSub}
          </Text>
        </Pressable>

        <Pressable
          accessibilityRole="button"
          accessibilityHint={s.joinGroupHikeHint}
          accessibilityState={{ disabled }}
          disabled={disabled}
          onPress={() => requireNameThen(onJoinGroup)}
          style={({ pressed }) => [
            styles.actionCard,
            {
              backgroundColor: colors.tint,
              borderColor: colors.primary,
              opacity: disabled ? 0.45 : pressed ? 0.85 : 1,
            },
          ]}
        >
          <MaterialCommunityIcons name="qrcode-scan" size={26} color={colors.onTint} />
          <Text numberOfLines={1} style={[textStyles.bodyStrong, { color: colors.onTint }]}>
            {s.joinGroup}
          </Text>
          <Text numberOfLines={2} style={[textStyles.label, styles.centerText, { color: colors.onTint }]}>
            {s.joinGroupSub}
          </Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    gap: 10,
  },
  savedRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    minHeight: 44,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 12,
    borderWidth: 1,
  },
  avatar: {
    width: 30,
    height: 30,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
  },
  grow: {
    flex: 1,
  },
  editBtn: {
    minHeight: 36,
    paddingHorizontal: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  nameField: {
    gap: 6,
  },
  input: {
    minHeight: 48,
    borderWidth: 1.5,
    borderRadius: 12,
    paddingHorizontal: 12,
  },
  actions: {
    flexDirection: 'row',
    gap: 8,
  },
  actionCard: {
    flex: 1,
    minHeight: 88,
    borderRadius: 14,
    borderWidth: 1.5,
    paddingHorizontal: 10,
    paddingVertical: 12,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
  },
  centerText: {
    textAlign: 'center',
    opacity: 0.9,
  },
});
