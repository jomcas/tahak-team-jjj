import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';

import { usePreferences, useStrings, useTheme } from '../../settings/preferences';
import { fonts, textStyles } from '../../theme/typography';
import type { HikeToolProps } from '../types';
import { splitAndFilterGuides } from './guideFilter';
import { GuideIcon } from './GuideIcon';
import { GuideScreen } from './GuideScreen';
import { localizeGuide } from './library';
import { closeGuide, library, openGuide, useOpenGuideId } from './store';
import strings from './strings';
import type { Guide } from './types';

function fill(template: string, values: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (match, name: string) =>
    name in values ? String(values[name]) : match,
  );
}

/**
 * Guides sheet inside full-screen Hike mode (inspired by Waymo's calm emergency split):
 * - Emergency Guides sit first in a quick-tap 2-column grid (red icons on blush only, ADR 0004).
 * - Trail & camp Guides follow below, filtered live by search.
 * - Opening a Guide shows large one-step-at-a-time cards with a toggle for the full Guide.
 */
export function HikeGuidesSheet({ onExpand }: HikeToolProps) {
  const s = useStrings(strings);
  const { language } = usePreferences();
  const { colors } = useTheme();
  const openId = useOpenGuideId();
  const guide = openId ? library.getGuide(openId) : undefined;
  const [query, setQuery] = useState('');
  const [detail, setDetail] = useState<{ id: string | null; step: number; full: boolean }>({
    id: null,
    step: 0,
    full: false,
  });
  const stepIndex = detail.id === openId ? detail.step : 0;
  const fullView = detail.id === openId ? detail.full : false;
  const setStepIndex = (updater: (prev: number) => number) =>
    setDetail((prev) => ({
      id: openId,
      step: updater(prev.id === openId ? prev.step : 0),
      full: prev.id === openId ? prev.full : false,
    }));
  const setFullView = (full: boolean) =>
    setDetail((prev) => ({
      id: openId,
      step: prev.id === openId ? prev.step : 0,
      full,
    }));

  const { emergency, ordinary } = useMemo(
    () => splitAndFilterGuides(library.guides, language, query),
    [language, query],
  );

  if (guide) {
    if (fullView) {
      return (
        <View style={styles.fill}>
          <View style={[styles.detailToolbar, { borderBottomColor: colors.line }]}>
            <Pressable
              accessibilityRole="button"
              onPress={() => setFullView(false)}
              style={[styles.modeToggle, { backgroundColor: colors.tint }]}
            >
              <Text style={[textStyles.labelStrong, { color: colors.onTint }]}>{s.showStepByStep}</Text>
            </Pressable>
          </View>
          <GuideScreen key={guide.id} guide={guide} onBack={closeGuide} />
        </View>
      );
    }

    const localized = localizeGuide(guide, language);
    const total = localized.steps.length;
    const current = Math.min(stepIndex, Math.max(0, total - 1));
    const isEmergency = localized.kind === 'emergency';

    return (
      <ScrollView contentContainerStyle={styles.detailContent}>
        <View style={styles.detailTopRow}>
          <Pressable
            accessibilityRole="button"
            onPress={closeGuide}
            style={[styles.chipButton, { backgroundColor: colors.page, borderColor: colors.line }]}
          >
            <MaterialCommunityIcons name="arrow-left" size={18} color={colors.ink} />
            <Text style={[textStyles.labelStrong, { color: colors.ink }]}>{s.back}</Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            onPress={() => setFullView(true)}
            style={[styles.chipButton, { backgroundColor: colors.tint, borderColor: colors.tint }]}
          >
            <Text style={[textStyles.labelStrong, { color: colors.onTint }]}>{s.showAllSteps}</Text>
          </Pressable>
        </View>

        <View style={styles.titleRow}>
          <GuideIcon id={localized.id} kind={localized.kind} size={48} />
          <Text accessibilityRole="header" style={[textStyles.title, styles.grow, { color: colors.ink }]}>
            {localized.title}
          </Text>
        </View>

        <Text style={[textStyles.body, { color: colors.muted }]}>{localized.summary}</Text>

        {total > 0 ? (
          <View style={[styles.stepBox, { backgroundColor: colors.page, borderColor: colors.line }]}>
            <Text style={[textStyles.labelStrong, { color: colors.trail }]}>
              {fill(s.stepOf, { current: current + 1, total })}
            </Text>
            <Text style={[styles.stepText, { color: colors.ink }]}>{localized.steps[current]}</Text>
            <View style={styles.dots}>
              {localized.steps.map((_, idx) => (
                <View
                  key={idx}
                  style={[
                    styles.dot,
                    idx === current
                      ? [styles.dotActive, { backgroundColor: colors.trail }]
                      : { backgroundColor: colors.line },
                  ]}
                />
              ))}
            </View>
            <View style={styles.stepActions}>
              <Pressable
                accessibilityRole="button"
                disabled={current === 0}
                onPress={() => setStepIndex((prev) => Math.max(0, prev - 1))}
                style={[
                  styles.stepBtn,
                  {
                    backgroundColor: colors.surface,
                    borderColor: colors.line,
                    borderWidth: 1,
                    opacity: current === 0 ? 0.4 : 1,
                  },
                ]}
              >
                <MaterialCommunityIcons name="chevron-left" size={20} color={colors.ink} />
                <Text style={[textStyles.bodyStrong, { color: colors.ink }]}>{s.previousStep}</Text>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                disabled={current >= total - 1}
                onPress={() => setStepIndex((prev) => Math.min(total - 1, prev + 1))}
                style={[
                  styles.stepBtn,
                  {
                    backgroundColor: colors.primary,
                    opacity: current >= total - 1 ? 0.4 : 1,
                  },
                ]}
              >
                <Text style={[textStyles.bodyStrong, { color: colors.onPrimary }]}>{s.nextStep}</Text>
                <MaterialCommunityIcons name="chevron-right" size={20} color={colors.onPrimary} />
              </Pressable>
            </View>
          </View>
        ) : null}

        <View
          style={[
            styles.callBox,
            { backgroundColor: isEmergency ? colors.blush : colors.butter },
          ]}
        >
          <MaterialCommunityIcons
            name="phone-alert-outline"
            size={22}
            color={isEmergency ? colors.dangerIcon : colors.onButter}
          />
          <Text
            style={[
              textStyles.label,
              styles.grow,
              { color: isEmergency ? colors.ink : colors.onButter },
            ]}
          >
            {localized.callForHelp}
          </Text>
        </View>
      </ScrollView>
    );
  }

  const renderGrid = (items: Guide[]) => (
    <View style={styles.grid}>
      {items.map((item) => (
        <Pressable
          key={item.id}
          accessibilityRole="button"
          onPress={() => openGuide(item.id)}
          style={({ pressed }) => [
            styles.card,
            {
              backgroundColor: colors.page,
              borderColor: colors.line,
              opacity: pressed ? 0.78 : 1,
            },
          ]}
        >
          <GuideIcon id={item.id} kind={item.kind} size={36} />
          <Text numberOfLines={2} style={[textStyles.labelStrong, styles.grow, { color: colors.ink }]}>
            {item.title[language]}
          </Text>
        </Pressable>
      ))}
    </View>
  );

  return (
    <ScrollView contentContainerStyle={styles.listContent} keyboardShouldPersistTaps="handled">
      <View style={[styles.searchBox, { backgroundColor: colors.page, borderColor: colors.line }]}>
        <MaterialCommunityIcons name="magnify" size={20} color={colors.muted} />
        <TextInput
          value={query}
          onChangeText={setQuery}
          onFocus={onExpand}
          placeholder={s.searchPlaceholder}
          placeholderTextColor={colors.muted}
          style={[styles.searchInput, textStyles.body, { color: colors.ink }]}
        />
      </View>

      {emergency.length > 0 ? (
        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <MaterialCommunityIcons name="alert-octagon-outline" size={18} color={colors.dangerIcon} />
            <Text style={[textStyles.labelStrong, { color: colors.muted }]}>{s.emergencySection}</Text>
          </View>
          {renderGrid(emergency)}
        </View>
      ) : null}

      {ordinary.length > 0 ? (
        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <MaterialCommunityIcons name="hiking" size={18} color={colors.primary} />
            <Text style={[textStyles.labelStrong, { color: colors.muted }]}>{s.ordinarySection}</Text>
          </View>
          {renderGrid(ordinary)}
        </View>
      ) : null}

      {emergency.length === 0 && ordinary.length === 0 ? (
        <Text style={[textStyles.body, styles.empty, { color: colors.muted }]}>{s.noMatches}</Text>
      ) : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  fill: {
    flex: 1,
  },
  listContent: {
    padding: 14,
    gap: 14,
  },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 12,
    minHeight: 44,
  },
  searchInput: {
    flex: 1,
    paddingVertical: 8,
  },
  section: {
    gap: 8,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  card: {
    width: '48.5%',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderRadius: 12,
    borderWidth: 1,
    padding: 10,
    minHeight: 60,
  },
  grow: {
    flex: 1,
  },
  empty: {
    textAlign: 'center',
    paddingVertical: 16,
  },
  detailToolbar: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderBottomWidth: StyleSheet.hairlineWidth,
    alignItems: 'flex-end',
  },
  modeToggle: {
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  detailContent: {
    padding: 14,
    gap: 12,
  },
  detailTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
  },
  chipButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderRadius: 10,
    borderWidth: 1,
    paddingHorizontal: 12,
    minHeight: 38,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  stepBox: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 14,
    gap: 10,
  },
  stepText: {
    fontFamily: fonts.bodyMedium,
    fontSize: 19,
    lineHeight: 27,
  },
  dots: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 2,
  },
  dot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  dotActive: {
    width: 20,
  },
  stepActions: {
    flexDirection: 'row',
    gap: 8,
  },
  stepBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    minHeight: 46,
    borderRadius: 12,
    paddingHorizontal: 10,
  },
  callBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    borderRadius: 12,
    padding: 12,
  },
});
