import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { useMemo, useState, type ReactNode } from 'react';
import {
  Animated,
  LayoutAnimation,
  PanResponder,
  Pressable,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
  type LayoutChangeEvent,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useStrings, useTheme } from '../../../settings/preferences';
import { textStyles } from '../../../theme/typography';
import strings from '../strings';
import type { IconName } from './parts';

const SWIPE_PX = 28;
/** A drag down this far (or a quick flick) closes the sheet from either height. */
const CLOSE_PX = 120;
const CLOSE_VELOCITY = 1.1;

/**
 * The bottom sheet host for every Hike-mode tool (Ask, Guides, Waypoints, Group, More).
 * Stops strictly below the top-right SOS control so SOS is never covered (ADR 0004).
 * Leaves a live map strip above in half height and expands on drag, tap, or input focus.
 * The whole top (grab handle and header) is the drag area: the sheet follows the finger,
 * a drag up expands it, a short drag down collapses it, and a long drag or flick down closes it.
 */
export function ToolSheet({
  icon,
  title,
  subtitle,
  expanded,
  topClearance,
  onExpandedChange,
  onClose,
  onLayout,
  children,
}: {
  icon: IconName;
  title: string;
  subtitle: string;
  expanded: boolean;
  /** Top pixels reserved for status bar + floating SOS control. */
  topClearance: number;
  onExpandedChange: (next: boolean) => void;
  onClose: () => void;
  onLayout?: (event: LayoutChangeEvent) => void;
  children: ReactNode;
}) {
  const s = useStrings(strings);
  const { colors } = useTheme();
  const { height: windowHeight } = useWindowDimensions();
  const insets = useSafeAreaInsets();

  const maxFull = Math.max(340, Math.round(windowHeight - topClearance - 8));
  const halfHeight = Math.min(maxFull, Math.max(340, Math.round(windowHeight * 0.56)));
  const sheetHeight = expanded ? maxFull : halfHeight;

  const toggleExpanded = (next: boolean) => {
    LayoutAnimation.configureNext(LayoutAnimation.create(200, 'easeInEaseOut', 'opacity'));
    onExpandedChange(next);
  };

  // How far the sheet is dragged down from where it rests (it follows the finger).
  const [dragY] = useState(() => new Animated.Value(0));
  const responder = useMemo(() => {
    const settle = () => Animated.spring(dragY, { toValue: 0, useNativeDriver: true, bounciness: 4 }).start();
    const isVertical = (dx: number, dy: number) => Math.abs(dy) > 8 && Math.abs(dy) > Math.abs(dx);
    return PanResponder.create({
      // Capture, so a drag that starts on the header's buttons still moves the sheet; a
      // plain tap still reaches them.
      onMoveShouldSetPanResponderCapture: (_, g) => isVertical(g.dx, g.dy),
      onMoveShouldSetPanResponder: (_, g) => isVertical(g.dx, g.dy),
      onPanResponderTerminationRequest: () => false,
      onPanResponderMove: (_, g) => dragY.setValue(Math.max(0, g.dy)),
      onPanResponderRelease: (_, g) => {
        if (g.dy > CLOSE_PX || g.vy > CLOSE_VELOCITY) {
          Animated.timing(dragY, { toValue: windowHeight, duration: 180, useNativeDriver: true }).start(() => {
            onClose();
            dragY.setValue(0);
          });
          return;
        }
        settle();
        if (g.dy < -SWIPE_PX && !expanded) {
          LayoutAnimation.configureNext(LayoutAnimation.create(200, 'easeInEaseOut', 'opacity'));
          onExpandedChange(true);
        } else if (g.dy > SWIPE_PX && expanded) {
          LayoutAnimation.configureNext(LayoutAnimation.create(200, 'easeInEaseOut', 'opacity'));
          onExpandedChange(false);
        }
      },
      onPanResponderTerminate: settle,
    });
  }, [dragY, windowHeight, expanded, onClose, onExpandedChange]);

  return (
    <Animated.View
      onLayout={onLayout}
      style={[
        styles.sheet,
        {
          height: sheetHeight,
          backgroundColor: colors.surface,
          borderTopColor: colors.line,
          paddingBottom: insets.bottom,
          transform: [{ translateY: dragY }],
        },
      ]}
    >
      <View {...responder.panHandlers}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={expanded ? s.sheetCollapse : s.sheetExpand}
        accessibilityState={{ expanded }}
        onPress={() => toggleExpanded(!expanded)}
        style={styles.grabArea}
      >
        <View style={[styles.grabHandle, { backgroundColor: colors.line }]} />
      </Pressable>

      <View style={[styles.header, { borderBottomColor: colors.line }]}>
        <View style={[styles.iconTile, { backgroundColor: colors.tint }]}>
          <MaterialCommunityIcons name={icon} size={22} color={colors.onTint} />
        </View>
        <View style={styles.titleBox}>
          <Text accessibilityRole="header" numberOfLines={1} style={[textStyles.heading, { color: colors.ink }]}>
            {title}
          </Text>
          <Text numberOfLines={1} style={[textStyles.label, { color: colors.muted }]}>
            {subtitle}
          </Text>
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={expanded ? s.sheetCollapse : s.sheetExpand}
          onPress={() => toggleExpanded(!expanded)}
          style={({ pressed }) => [
            styles.headerButton,
            { backgroundColor: colors.page, borderColor: colors.line, opacity: pressed ? 0.75 : 1 },
          ]}
        >
          <MaterialCommunityIcons
            name={expanded ? 'arrow-collapse-vertical' : 'arrow-expand-vertical'}
            size={20}
            color={colors.ink}
          />
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={s.sheetBackToMap}
          onPress={onClose}
          style={({ pressed }) => [
            styles.headerButton,
            { backgroundColor: colors.page, borderColor: colors.line, opacity: pressed ? 0.75 : 1 },
          ]}
        >
          <MaterialCommunityIcons name="map-outline" size={20} color={colors.ink} />
        </Pressable>
      </View>
      </View>

      <View style={styles.body}>{children}</View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  sheet: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    borderTopWidth: StyleSheet.hairlineWidth,
    elevation: 8,
    shadowColor: '#000000',
    shadowOpacity: 0.22,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: -6 },
    overflow: 'hidden',
  },
  grabArea: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 10,
  },
  grabHandle: {
    width: 40,
    height: 5,
    borderRadius: 3,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 14,
    paddingBottom: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  iconTile: {
    width: 38,
    height: 38,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  titleBox: {
    flex: 1,
    gap: 1,
  },
  headerButton: {
    width: 40,
    height: 40,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  body: {
    flex: 1,
  },
});
