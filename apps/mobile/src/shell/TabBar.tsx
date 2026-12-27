import type { BottomTabBarProps } from '@react-navigation/bottom-tabs';
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { Animated, Easing, Pressable, StyleSheet, Text, View, type LayoutChangeEvent } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import shellStrings from '../i18n/shell.strings';
import { useStrings, useTheme } from '../settings/preferences';
import { TahakIcon } from '../theme/TahakIcon';
import { textStyles } from '../theme/typography';
import { hikeFrameStore, isHikeImmersive, restoreHike } from './hikeFrame';
import { TABS, type TabDefinition } from './tabs';

const INDICATOR_WIDTH = 28;
const SLIDE_MS = 200;

function TabItem({
  tab,
  label,
  focused,
  onPress,
}: {
  tab: TabDefinition;
  label: string;
  focused: boolean;
  onPress: () => void;
}) {
  const { colors } = useTheme();
  const [pressScale] = useState(() => new Animated.Value(1));

  const animateScale = (toValue: number, duration: number) => {
    Animated.timing(pressScale, {
      toValue,
      duration,
      easing: Easing.out(Easing.quad),
      useNativeDriver: true,
    }).start();
  };

  return (
    <Pressable
      accessibilityRole="tab"
      accessibilityLabel={label}
      accessibilityState={{ selected: focused }}
      onPress={onPress}
      onPressIn={() => animateScale(0.92, 90)}
      onPressOut={() => animateScale(1, 140)}
      style={styles.tab}
    >
      <Animated.View
        style={[
          styles.tabInner,
          { opacity: focused ? 1 : 0.72, transform: [{ scale: pressScale }] },
        ]}
      >
        <TahakIcon
          name={tab.icon}
          size={24}
          color={focused ? colors.trail : colors.muted}
        />
        <Text
          numberOfLines={1}
          adjustsFontSizeToFit
          style={
            focused
              ? [textStyles.labelStrong, { color: colors.ink }]
              : [textStyles.label, { color: colors.muted }]
          }
        >
          {label}
        </Text>
      </Animated.View>
    </Pressable>
  );
}

/**
 * Five bottom tabs following JoyRide's navigation bar principles:
 * - Clean surface separation with hairline border and subtle elevation over maps/lists
 * - High-contrast active state with no floating pill behind icons
 * - Crisp sliding top indicator bar that glides to the active tab
 * - Subtle tactile press feedback and thumb-zone safe-area ergonomics
 * Hidden while full-screen Hike mode is open; when minimized mid-Hike, shows a return bar above
 * the tabs so one tap brings Hike mode back.
 */
export function TabBar({ state, navigation }: BottomTabBarProps) {
  const { colors } = useTheme();
  const s = useStrings(shellStrings);
  const insets = useSafeAreaInsets();
  const frame = useSyncExternalStore(hikeFrameStore.subscribe, hikeFrameStore.getSnapshot);
  const [barWidth, setBarWidth] = useState(0);
  const [indicatorX] = useState(() => new Animated.Value(0));
  const hasPositioned = useRef(false);

  const visibleTabs = TABS.flatMap((tab) => {
    const route = state.routes.find((candidate) => candidate.name === tab.id);
    return route ? [{ tab, route }] : [];
  });

  const activeRoute = state.routes[state.index];
  const activeRouteKey = activeRoute?.key;
  const activeRouteName = activeRoute?.name;
  const hidden = isHikeImmersive(frame) && activeRouteName === 'hike';

  const activeIndex = Math.max(
    0,
    visibleTabs.findIndex(({ route }) => route.key === activeRouteKey),
  );

  useEffect(() => {
    if (hidden || barWidth <= 0 || visibleTabs.length === 0) return;
    const tabWidth = barWidth / visibleTabs.length;
    const targetX = activeIndex * tabWidth + (tabWidth - INDICATOR_WIDTH) / 2;

    if (!hasPositioned.current) {
      hasPositioned.current = true;
      indicatorX.setValue(targetX);
      return;
    }

    Animated.timing(indicatorX, {
      toValue: targetX,
      duration: SLIDE_MS,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start();
  }, [activeIndex, barWidth, hidden, indicatorX, visibleTabs.length]);

  if (hidden) {
    return null;
  }

  const returnToHike = () => {
    restoreHike();
    navigation.navigate('hike');
  };

  const onBarLayout = (event: LayoutChangeEvent) => {
    setBarWidth(event.nativeEvent.layout.width);
  };

  return (
    <View>
      {frame.running ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={s.hikeReturnAction}
          onPress={returnToHike}
          style={({ pressed }) => [
            styles.returnBar,
            { backgroundColor: colors.primary, opacity: pressed ? 0.88 : 1 },
          ]}
        >
          <TahakIcon name="route" size={20} color={colors.onPrimary} />
          <Text numberOfLines={1} style={[textStyles.labelStrong, styles.returnText, { color: colors.onPrimary }]}>
            {frame.trailName || s.hikeReturnBar}
          </Text>
          <View style={[styles.returnPill, { backgroundColor: colors.trail }]}>
            <Text style={[textStyles.labelStrong, { color: colors.onDanger }]}>{s.hikeReturnAction}</Text>
          </View>
        </Pressable>
      ) : null}
      <View
        accessibilityRole="tablist"
        onLayout={onBarLayout}
        style={[
          styles.bar,
          {
            backgroundColor: colors.surface,
            borderTopColor: colors.line,
            paddingBottom: Math.max(insets.bottom, 10),
          },
        ]}
      >
        {barWidth > 0 ? (
          <Animated.View
            pointerEvents="none"
            style={[
              styles.indicator,
              {
                backgroundColor: colors.trail,
                transform: [{ translateX: indicatorX }],
              },
            ]}
          />
        ) : null}

        {visibleTabs.map(({ tab, route }) => {
          const focused = route.key === activeRouteKey;
          const label = s[tab.labelKey];

          const onPress = () => {
            if (tab.id === 'hike' && frame.running) restoreHike();
            const event = navigation.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
            if (!focused && !event.defaultPrevented) navigation.navigate(route.name);
          };

          return (
            <TabItem
              key={route.key}
              tab={tab}
              label={label}
              focused={focused}
              onPress={onPress}
            />
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  returnBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  returnText: {
    flex: 1,
  },
  returnPill: {
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  bar: {
    flexDirection: 'row',
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingTop: 10,
    shadowColor: '#000000',
    shadowOpacity: 0.08,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: -2 },
    elevation: 8,
  },
  indicator: {
    position: 'absolute',
    top: 0,
    left: 0,
    width: INDICATOR_WIDTH,
    height: 3,
    borderBottomLeftRadius: 3,
    borderBottomRightRadius: 3,
  },
  tab: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 50,
  },
  tabInner: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3,
  },
});
