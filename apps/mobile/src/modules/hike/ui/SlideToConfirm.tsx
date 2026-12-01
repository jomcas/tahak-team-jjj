import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { useMemo, useState } from 'react';
import { Animated, PanResponder, StyleSheet, Text, View, type LayoutChangeEvent } from 'react-native';

import { useTheme } from '../../../settings/preferences';
import { textStyles } from '../../../theme/typography';
import type { IconName } from './parts';

const HEIGHT = 56;
const KNOB = 48;
const PAD = (HEIGHT - KNOB) / 2;
/** How far along the track counts as done. */
const DONE_AT = 0.85;

/**
 * A slide-to-confirm control for actions that must never happen by accident (ending a Hike:
 * a pocket, a glove or a stumble can tap, but not drag the knob across). Releasing early springs
 * the knob back. Screen readers get one "activate" action instead of the drag.
 */
export function SlideToConfirm({
  label,
  accessibilityLabel,
  onConfirm,
  icon = 'flag-checkered',
}: {
  label: string;
  /** The action's name, e.g. "End Hike"; the label says how to do it. */
  accessibilityLabel: string;
  onConfirm: () => void;
  icon?: IconName;
}) {
  const { colors } = useTheme();
  const [x] = useState(() => new Animated.Value(0));
  const [width, setWidth] = useState(0);
  const travel = Math.max(0, width - KNOB - PAD * 2);

  const responder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onMoveShouldSetPanResponder: (_, g) => Math.abs(g.dx) > Math.abs(g.dy),
        // The sheet around it must not take the drag over.
        onPanResponderTerminationRequest: () => false,
        onPanResponderMove: (_, g) => x.setValue(Math.max(0, Math.min(travel, g.dx))),
        onPanResponderRelease: (_, g) => {
          if (travel > 0 && g.dx >= travel * DONE_AT) {
            Animated.timing(x, { toValue: travel, duration: 120, useNativeDriver: false }).start(() => {
              onConfirm();
              x.setValue(0);
            });
          } else {
            Animated.spring(x, { toValue: 0, useNativeDriver: false, bounciness: 6 }).start();
          }
        },
        onPanResponderTerminate: () => {
          Animated.spring(x, { toValue: 0, useNativeDriver: false }).start();
        },
      }),
    [x, travel, onConfirm],
  );

  const fillWidth = x.interpolate({ inputRange: [0, Math.max(1, travel)], outputRange: [KNOB + PAD * 2, Math.max(KNOB + PAD * 2, width)], extrapolate: 'clamp' });
  const textOpacity = x.interpolate({ inputRange: [0, Math.max(1, travel * 0.6)], outputRange: [1, 0], extrapolate: 'clamp' });

  return (
    <View
      accessible
      accessibilityRole="adjustable"
      accessibilityLabel={accessibilityLabel}
      accessibilityHint={label}
      accessibilityActions={[{ name: 'activate', label: accessibilityLabel }]}
      onAccessibilityAction={(event) => {
        if (event.nativeEvent.actionName === 'activate') onConfirm();
      }}
      onLayout={(event: LayoutChangeEvent) => setWidth(event.nativeEvent.layout.width)}
      style={[styles.track, { backgroundColor: colors.tint, borderColor: colors.primary }]}
    >
      <Animated.View style={[styles.fill, { backgroundColor: colors.primary, width: fillWidth }]} />
      <Animated.View style={[styles.labelRow, { opacity: textOpacity }]} pointerEvents="none">
        <MaterialCommunityIcons name={icon} size={20} color={colors.onTint} />
        <Text style={[styles.label, { color: colors.onTint }]} numberOfLines={1}>
          {label}
        </Text>
      </Animated.View>
      <Animated.View
        {...responder.panHandlers}
        hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
        style={[styles.knob, { backgroundColor: colors.primary, transform: [{ translateX: x }] }]}
      >
        <MaterialCommunityIcons name="chevron-double-right" size={28} color={colors.onPrimary} />
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  track: {
    height: HEIGHT,
    borderRadius: HEIGHT / 2,
    borderWidth: 1.5,
    justifyContent: 'center',
    overflow: 'hidden',
  },
  fill: {
    position: 'absolute',
    left: 0,
    top: 0,
    bottom: 0,
    borderRadius: HEIGHT / 2,
    opacity: 0.25,
  },
  labelRow: {
    ...StyleSheet.absoluteFill,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingLeft: KNOB,
  },
  label: {
    ...textStyles.heading,
    fontSize: 20,
  },
  knob: {
    position: 'absolute',
    left: PAD - 1.5,
    width: KNOB,
    height: KNOB,
    borderRadius: KNOB / 2,
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 2,
  },
});
