import { useCallback, useMemo, useState, type ReactNode } from 'react';
import {
  LayoutAnimation,
  PanResponder,
  Pressable,
  ScrollView,
  StyleSheet,
  useWindowDimensions,
  View,
} from 'react-native';

import { useStrings, useTheme } from '../../../settings/preferences';
import strings from '../strings';
import { Panel } from './parts';

/** A vertical drag this far on the handle switches the height. */
const SWIPE_PX = 24;

/**
 * The panel at the bottom of the Hike map, at one of two heights so the map stays visible
 * (map first; Mobbin refs: AllTrails recording bar, Apple Maps route sheet). `peek` always shows;
 * `more` shows when the hiker drags the handle up or taps it, and scrolls when it is long.
 */
export function MapSheet({
  peek,
  more,
  footer,
  initiallyExpanded = false,
}: {
  peek: ReactNode | ((expanded: boolean) => ReactNode);
  more?: ReactNode;
  /** Always pinned at the bottom of the card (e.g. the primary Start CTA). */
  footer?: ReactNode;
  initiallyExpanded?: boolean;
}) {
  const s = useStrings(strings);
  const { colors } = useTheme();
  const { height } = useWindowDimensions();
  const [expanded, setExpandedState] = useState(initiallyExpanded);
  const hasMore = more !== undefined && more !== null && more !== false;

  const setExpanded = useCallback((next: boolean) => {
    LayoutAnimation.configureNext(LayoutAnimation.create(220, 'easeInEaseOut', 'opacity'));
    setExpandedState(next);
  }, []);

  const responder = useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponder: (_, g) => Math.abs(g.dy) > 8 && Math.abs(g.dy) > Math.abs(g.dx),
        onPanResponderRelease: (_, g) => {
          if (g.dy < -SWIPE_PX) setExpanded(true);
          else if (g.dy > SWIPE_PX) setExpanded(false);
        },
      }),
    [setExpanded],
  );

  return (
    <Panel style={hasMore ? styles.panel : null}>
      {hasMore ? (
        <Pressable
          {...responder.panHandlers}
          accessibilityRole="button"
          accessibilityLabel={expanded ? s.sheetLess : s.sheetMore}
          accessibilityState={{ expanded }}
          onPress={() => setExpanded(!expanded)}
          hitSlop={{ top: 12, bottom: 4, left: 40, right: 40 }}
          style={styles.handleArea}
        >
          <View style={[styles.handle, { backgroundColor: colors.line }]} />
        </Pressable>
      ) : null}
      <View style={styles.content}>
        {typeof peek === 'function' ? peek(expanded) : peek}
        {hasMore && expanded ? (
          <ScrollView
            style={{ maxHeight: Math.round(height * 0.42) }}
            contentContainerStyle={styles.more}
            keyboardShouldPersistTaps="handled"
          >
            {more}
          </ScrollView>
        ) : null}
        {footer}
      </View>
    </Panel>
  );
}

const styles = StyleSheet.create({
  panel: {
    paddingTop: 0,
    gap: 0,
  },
  handleArea: {
    alignSelf: 'center',
    paddingVertical: 8,
    paddingHorizontal: 40,
  },
  handle: {
    width: 40,
    height: 5,
    borderRadius: 3,
  },
  content: {
    gap: 12,
  },
  more: {
    gap: 12,
    paddingBottom: 2,
  },
});
