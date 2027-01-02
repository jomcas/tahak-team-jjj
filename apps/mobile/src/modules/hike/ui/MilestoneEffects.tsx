import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import {
  Animated,
  Easing,
  Pressable,
  StyleSheet,
  Text,
  Vibration,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useStrings, useTheme } from '../../../settings/preferences';
import type { Palette } from '../../../theme/tokens';
import { textStyles } from '../../../theme/typography';
import { fill, formatDistance } from '../format';
import strings from '../strings';
import type { HikeEnding } from '../trail/ending';
import type { MilestoneKind } from '../trail/milestones';
import { formatClock, formatSteps } from '../trail/recording';
import type { IconName } from './parts';

export type MilestonePayload = {
  kind: MilestoneKind;
  ending?: HikeEnding;
  trailName: string;
  summitName?: string | null;
  elevationM?: number | null;
  distanceM?: number;
  steps?: number;
  elevationGainM?: number;
  movingS?: number;
};

type ParticleSpec = {
  id: number;
  dx: number;
  dy: number;
  driftY: number;
  spinDeg: number;
  size: number;
  shape: 'dot' | 'ribbon' | 'diamond';
  colorKey: 'trail' | 'butter' | 'primary' | 'sky' | 'peach';
  delayMs: number;
};

const COLOR_KEYS: readonly ParticleSpec['colorKey'][] = ['trail', 'butter', 'primary', 'sky', 'peach'];
const SHAPES: readonly ParticleSpec['shape'][] = ['ribbon', 'dot', 'diamond', 'ribbon'];

/** Deterministic 24-particle burst choreography (pure math, zero render randomness). */
function buildParticles(kind: MilestoneKind): ParticleSpec[] {
  const count = kind === 'start' ? 16 : 24;
  const list: ParticleSpec[] = [];
  for (let i = 0; i < count; i++) {
    const angle = (i / count) * Math.PI * 2 + (i % 2 === 0 ? 0.14 : -0.14);
    const radius = kind === 'start' ? 76 + (i % 4) * 28 : 96 + (i % 5) * 32;
    const dx = Math.cos(angle) * radius;
    const dy =
      kind === 'start'
        ? -Math.abs(Math.sin(angle) * radius) - 48 - (i % 3) * 24
        : Math.sin(angle) * radius - 26;
    list.push({
      id: i,
      dx,
      dy,
      driftY: kind === 'start' ? -36 - (i % 3) * 18 : 72 + (i % 4) * 26,
      spinDeg: (i % 2 === 0 ? 1 : -1) * (180 + (i % 4) * 90),
      size: 7 + (i % 3) * 3,
      shape: SHAPES[i % SHAPES.length],
      colorKey: COLOR_KEYS[i % COLOR_KEYS.length],
      delayMs: (i % 6) * 45,
    });
  }
  return list;
}

const MEDALLION_ICON: Record<MilestoneKind, IconName> = {
  start: 'hiking',
  summit: 'flag-variant',
  complete: 'trophy-outline',
};

const START_AUTO_DISMISS_MS = 3200;

/**
 * Full-screen celebratory special effects overlay for three Hike milestones:
 * - 'start': Good luck sunrise pulse & rising sparks (auto-dismisses cleanly)
 * - 'summit': Summit peak shockwave, rotating rays, & radial confetti burst
 * - 'complete': Trail completion trophy fanfare, confetti ribbons, & final stats
 *
 * Strictly follows ADR 0004 (no red anywhere; warm outdoor hues only) and sits below the
 * shell's floating SOS control so emergency access is never blocked.
 */
export function MilestoneEffects({
  milestone,
  topClearance,
  onDismiss,
  onCapture,
  question,
}: {
  milestone: MilestonePayload;
  topClearance: number;
  onDismiss: () => void;
  /** Opens the camera for a Memory: the summit card's main button when given. */
  onCapture?: () => void;
  /** A choice asked right on the card (the way down, at the summit), in place of the stats. */
  question?: ReactNode;
}) {
  const s = useStrings(strings);
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const { kind } = milestone;

  const particles = useMemo(() => buildParticles(kind), [kind]);

  // Core animations (all native-driver compatible for smooth 60 fps on Android).
  const [anim] = useState(() => ({
    backdrop: new Animated.Value(0),
    badgeScale: new Animated.Value(0.35),
    cardSlide: new Animated.Value(28),
    cardOpacity: new Animated.Value(0),
    spin: new Animated.Value(0),
    ring1: new Animated.Value(0),
    ring2: new Animated.Value(0),
    ring3: new Animated.Value(0),
    burst: new Animated.Value(0),
  }));
  const { backdrop, badgeScale, cardSlide, cardOpacity, spin, ring1, ring2, ring3, burst } = anim;

  useEffect(() => {
    // Celebratory tactile pulse (never throws if haptics/vibration is unavailable).
    try {
      if (kind === 'start') Vibration.vibrate(40);
      else if (kind === 'summit') Vibration.vibrate([0, 60, 70, 120]);
      else Vibration.vibrate([0, 50, 55, 50, 55, 140]);
    } catch {
      // ignore
    }

    const pulseRing = (val: Animated.Value, delay: number) =>
      Animated.loop(
        Animated.sequence([
          Animated.delay(delay),
          Animated.timing(val, {
            toValue: 1,
            duration: 1500,
            easing: Easing.out(Easing.cubic),
            useNativeDriver: true,
          }),
          Animated.timing(val, { toValue: 0, duration: 0, useNativeDriver: true }),
        ]),
      );

    const spinLoop = Animated.loop(
      Animated.timing(spin, {
        toValue: 1,
        duration: 12000,
        easing: Easing.linear,
        useNativeDriver: true,
      }),
    );

    const entry = Animated.parallel([
      Animated.timing(backdrop, {
        toValue: 1,
        duration: 240,
        useNativeDriver: true,
      }),
      Animated.spring(badgeScale, {
        toValue: 1,
        friction: 5,
        tension: 95,
        useNativeDriver: true,
      }),
      Animated.timing(cardOpacity, {
        toValue: 1,
        duration: 320,
        delay: 110,
        useNativeDriver: true,
      }),
      Animated.timing(cardSlide, {
        toValue: 0,
        duration: 340,
        delay: 110,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.timing(burst, {
        toValue: 1,
        duration: kind === 'start' ? 1600 : 1900,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
    ]);

    const r1 = pulseRing(ring1, 0);
    const r2 = pulseRing(ring2, 480);
    const r3 = pulseRing(ring3, 960);

    entry.start();
    r1.start();
    r2.start();
    r3.start();
    spinLoop.start();

    const autoTimer = kind === 'start' ? setTimeout(onDismiss, START_AUTO_DISMISS_MS) : null;

    return () => {
      if (autoTimer) clearTimeout(autoTimer);
      entry.stop();
      r1.stop();
      r2.stop();
      r3.stop();
      spinLoop.stop();
    };
  }, [backdrop, badgeScale, burst, cardOpacity, cardSlide, kind, onDismiss, ring1, ring2, ring3, spin]);

  const summitOnly = kind === 'complete' && milestone.ending === 'summit_reached';
  const kicker =
    kind === 'start'
      ? s.milestoneStartKicker
      : kind === 'summit'
        ? s.milestoneSummitKicker
        : summitOnly
          ? s.endingSummitKicker
          : s.milestoneCompleteKicker;
  const title =
    kind === 'start'
      ? s.milestoneStartTitle
      : kind === 'summit'
        ? s.milestoneSummitTitle
        : summitOnly
          ? s.endingSummitTitle
          : s.milestoneCompleteTitle;
  const body =
    kind === 'start'
      ? fill(s.milestoneStartBody, { trail: milestone.trailName })
      : kind === 'summit'
        ? milestone.summitName
          ? fill(s.milestoneSummitBody, { name: milestone.summitName })
          : fill(s.milestoneSummitBodyGeneric, { trail: milestone.trailName })
        : fill(summitOnly ? s.endingSummitBody : s.milestoneCompleteBody, { trail: milestone.trailName });
  const actionLabel =
    kind === 'start'
      ? s.milestoneStartAction
      : kind === 'summit'
        ? s.milestoneSummitAction
        : s.milestoneCompleteAction;
  const medallionIcon: IconName = summitOnly ? 'flag-variant' : MEDALLION_ICON[kind];

  const accentBg = kind === 'summit' ? colors.trail : colors.primary;
  const accentInk = kind === 'summit' ? colors.onDanger : colors.onPrimary;
  const ringColor = kind === 'summit' ? colors.butter : colors.trail;
  const spinDeg = spin.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '360deg'] });

  const renderRing = (val: Animated.Value, stroke: string) => (
    <Animated.View
      pointerEvents="none"
      style={[
        styles.shockwave,
        {
          borderColor: stroke,
          opacity: val.interpolate({ inputRange: [0, 0.2, 1], outputRange: [0, 0.65, 0] }),
          transform: [{ scale: val.interpolate({ inputRange: [0, 1], outputRange: [0.6, 2.35] }) }],
        },
      ]}
    />
  );

  const statItems: { label: string; value: string }[] = [];
  if (kind === 'summit') {
    if (typeof milestone.elevationM === 'number' && Number.isFinite(milestone.elevationM)) {
      statItems.push({ label: s.statMaxElev, value: `${Math.round(milestone.elevationM)} m` });
    }
    if (typeof milestone.elevationGainM === 'number') {
      statItems.push({
        label: s.statElevGain,
        value: fill(s.splitElevGain, { m: Math.round(milestone.elevationGainM) }),
      });
    }
    if (typeof milestone.steps === 'number') {
      statItems.push({ label: s.statSteps, value: formatSteps(milestone.steps) });
    }
  } else if (kind === 'complete') {
    if (typeof milestone.distanceM === 'number') {
      statItems.push({ label: s.statDistance, value: formatDistance(milestone.distanceM) });
    }
    if (typeof milestone.steps === 'number') {
      statItems.push({ label: s.statSteps, value: formatSteps(milestone.steps) });
    }
    if (typeof milestone.elevationGainM === 'number') {
      statItems.push({
        label: s.statElevGain,
        value: fill(s.splitElevGain, { m: Math.round(milestone.elevationGainM) }),
      });
    }
    if (typeof milestone.movingS === 'number') {
      statItems.push({ label: s.statMovingTime, value: formatClock(milestone.movingS) });
    }
  }

  return (
    <Animated.View
      style={[
        styles.overlay,
        {
          opacity: backdrop,
          backgroundColor: colors.scrim,
          paddingTop: topClearance + 12,
          paddingBottom: Math.max(insets.bottom, 20),
        },
      ]}
    >
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={actionLabel}
        onPress={kind === 'start' ? onDismiss : undefined}
        style={styles.centerStage}
      >
        <View style={styles.fxOrigin} pointerEvents="none">
          {renderRing(ring1, ringColor)}
          {renderRing(ring2, colors.peach)}
          {renderRing(ring3, colors.tint)}

          {particles.map((p) => {
            const fillHex = colorForKey(colors, p.colorKey);
            const tx = burst.interpolate({ inputRange: [0, 0.55, 1], outputRange: [0, p.dx, p.dx * 1.18] });
            const ty = burst.interpolate({
              inputRange: [0, 0.5, 1],
              outputRange: [0, p.dy, p.dy + p.driftY],
            });
            const pOpacity = burst.interpolate({
              inputRange: [0, 0.12, 0.72, 1],
              outputRange: [0, 1, 0.9, 0],
            });
            const pScale = burst.interpolate({
              inputRange: [0, 0.18, 1],
              outputRange: [0.3, 1.15, 0.7],
            });
            const pRot = burst.interpolate({
              inputRange: [0, 1],
              outputRange: ['0deg', `${p.spinDeg}deg`],
            });
            return (
              <Animated.View
                key={p.id}
                style={[
                  styles.particle,
                  p.shape === 'dot'
                    ? { width: p.size, height: p.size, borderRadius: p.size / 2 }
                    : p.shape === 'ribbon'
                      ? { width: p.size * 1.5, height: p.size * 0.55, borderRadius: 3 }
                      : { width: p.size, height: p.size, borderRadius: 2 },
                  {
                    backgroundColor: fillHex,
                    opacity: pOpacity,
                    transform: [{ translateX: tx }, { translateY: ty }, { scale: pScale }, { rotate: pRot }],
                  },
                ]}
              />
            );
          })}

          <Animated.View
            style={[
              styles.sunbeamRing,
              {
                borderColor: colors.butter,
                transform: [{ rotate: spinDeg }, { scale: badgeScale }],
              },
            ]}
          />

          <Animated.View
            style={[
              styles.medallionOuter,
              {
                backgroundColor: colors.surface,
                borderColor: colors.trail,
                transform: [{ scale: badgeScale }],
              },
            ]}
          >
            <View style={[styles.medallionInner, { backgroundColor: accentBg }]}>
              <MaterialCommunityIcons name={medallionIcon} size={48} color={accentInk} />
            </View>
          </Animated.View>
        </View>

        <Animated.View
          style={[
            styles.card,
            {
              backgroundColor: colors.surface,
              borderColor: colors.line,
              opacity: cardOpacity,
              transform: [{ translateY: cardSlide }],
            },
          ]}
        >
          <View style={[styles.kickerPill, { backgroundColor: kind === 'summit' ? colors.peach : colors.tint }]}>
            <Text
              style={[
                textStyles.labelStrong,
                { color: kind === 'summit' ? colors.onPeach : colors.onTint },
              ]}
            >
              {kicker}
            </Text>
          </View>

          <Text accessibilityRole="header" style={[styles.headline, { color: colors.ink }]}>
            {title}
          </Text>
          <Text style={[textStyles.body, styles.bodyText, { color: colors.muted }]}>{body}</Text>

          {question ? (
            <View style={styles.question}>{question}</View>
          ) : statItems.length > 0 ? (
            <View style={styles.statsWrap}>
              {statItems.map((item) => (
                <View key={item.label} style={[styles.statPill, { backgroundColor: colors.page }]}>
                  <Text style={[textStyles.label, { color: colors.muted }]}>{item.label}</Text>
                  <Text style={[styles.statVal, { color: colors.ink }]}>{item.value}</Text>
                </View>
              ))}
            </View>
          ) : null}

          {onCapture ? (
            <Pressable
              accessibilityRole="button"
              onPress={onCapture}
              style={({ pressed }) => [
                styles.cta,
                { backgroundColor: colors.primary, opacity: pressed ? 0.85 : 1 },
              ]}
            >
              <MaterialCommunityIcons name="camera-outline" size={20} color={colors.onPrimary} />
              <Text style={[textStyles.bodyStrong, { color: colors.onPrimary }]}>{s.milestoneSummitCapture}</Text>
            </Pressable>
          ) : null}
          <Pressable
            accessibilityRole="button"
            onPress={onDismiss}
            style={({ pressed }) => [
              styles.cta,
              onCapture ? styles.ctaSecond : null,
              { backgroundColor: onCapture ? colors.tint : colors.primary, opacity: pressed ? 0.85 : 1 },
            ]}
          >
            <Text style={[textStyles.bodyStrong, { color: onCapture ? colors.onTint : colors.onPrimary }]}>
              {actionLabel}
            </Text>
            <MaterialCommunityIcons name="arrow-right" size={20} color={onCapture ? colors.onTint : colors.onPrimary} />
          </Pressable>
        </Animated.View>
      </Pressable>
    </Animated.View>
  );
}

function colorForKey(colors: Palette, key: ParticleSpec['colorKey']): string {
  switch (key) {
    case 'trail':
      return colors.trail;
    case 'butter':
      return colors.butter;
    case 'primary':
      return colors.primary;
    case 'sky':
      return colors.sky;
    case 'peach':
      return colors.peach;
  }
}

const styles = StyleSheet.create({
  question: {
    alignSelf: 'stretch',
  },
  overlay: {
    ...StyleSheet.absoluteFill,
    paddingHorizontal: 20,
    justifyContent: 'center',
  },
  centerStage: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: 20,
  },
  fxOrigin: {
    width: 140,
    height: 140,
    alignItems: 'center',
    justifyContent: 'center',
  },
  shockwave: {
    position: 'absolute',
    width: 112,
    height: 112,
    borderRadius: 56,
    borderWidth: 3,
  },
  particle: {
    position: 'absolute',
  },
  sunbeamRing: {
    position: 'absolute',
    width: 126,
    height: 126,
    borderRadius: 63,
    borderWidth: 3,
    borderStyle: 'dashed',
  },
  medallionOuter: {
    width: 108,
    height: 108,
    borderRadius: 54,
    borderWidth: 4,
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 8,
    shadowColor: '#000000',
    shadowOpacity: 0.28,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 6 },
  },
  medallionInner: {
    width: 88,
    height: 88,
    borderRadius: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  card: {
    width: '100%',
    maxWidth: 360,
    borderRadius: 22,
    borderWidth: 1,
    padding: 20,
    alignItems: 'center',
    gap: 10,
    elevation: 8,
    shadowColor: '#000000',
    shadowOpacity: 0.24,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 6 },
  },
  kickerPill: {
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 4,
  },
  headline: {
    ...textStyles.title,
    fontSize: 32,
    lineHeight: 36,
    textAlign: 'center',
  },
  bodyText: {
    textAlign: 'center',
  },
  statsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: 8,
    width: '100%',
    marginTop: 4,
  },
  statPill: {
    minWidth: '45%',
    flexGrow: 1,
    borderRadius: 12,
    paddingVertical: 8,
    paddingHorizontal: 10,
    alignItems: 'center',
    gap: 2,
  },
  statVal: {
    ...textStyles.number,
    fontSize: 22,
    lineHeight: 25,
  },
  cta: {
    marginTop: 6,
    width: '100%',
    minHeight: 52,
    borderRadius: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingHorizontal: 18,
  },
  ctaSecond: {
    marginTop: 0,
  },
});
