import type { ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { useStrings, useTheme } from '../../../settings/preferences';
import { textStyles } from '../../../theme/typography';
import { ForecastChip } from '../../forecast';
import { fill } from '../format';
import strings from '../strings';
import type { HikeView } from '../trail/progress';
import { EndSuggestion } from './EndSuggestion';
import { MapSheet } from './MapSheet';
import { SlideToConfirm } from './SlideToConfirm';

/**
 * During a Hike, at the bottom of the map (docs/plan.md, U3). Peek: the orange progress bar and
 * the slide to end the Hike, or, back near the jump-off, the suggestion to finish. Dragged up:
 * the Trail's name, the Destination's Forecast chip and `extra` (the Group Hike card). The next
 * Waypoint is in its own banner at the top of the map (NextWaypointBanner).
 */
export function HikePanel({
  destinationId,
  trailName,
  view,
  onEnd,
  onDismissEnd,
  extra,
}: {
  destinationId: string;
  trailName: string;
  /** null until the first position arrives. */
  view: HikeView | null;
  onEnd: () => void;
  onDismissEnd: () => void;
  extra?: ReactNode;
}) {
  const s = useStrings(strings);
  const { colors } = useTheme();
  const percent = view ? Math.round(view.progress * 100) : 0;

  const peek = view?.suggestEnd ? (
    <EndSuggestion onEnd={onEnd} onDismiss={onDismissEnd} />
  ) : (
    <>
      {view ? (
        <View style={styles.progress}>
          <Text style={[textStyles.labelStrong, styles.numbers, { color: colors.ink }]}>
            {fill(view.leg === 'up' ? s.progressUp : s.progressDown, { percent })}
          </Text>
          <View
            accessibilityRole="progressbar"
            accessibilityLabel={s.progressLabel}
            accessibilityValue={{ min: 0, max: 100, now: percent }}
            style={[styles.track, { backgroundColor: colors.peach, borderColor: colors.trailOutline }]}
          >
            <View style={[styles.bar, { backgroundColor: colors.trail, width: `${percent}%` }]} />
          </View>
        </View>
      ) : null}
      <SlideToConfirm label={s.slideToEnd} accessibilityLabel={s.endHike} onConfirm={onEnd} />
    </>
  );

  return (
    <MapSheet
      peek={peek}
      more={
        <>
          <Text style={[textStyles.labelStrong, { color: colors.muted }]} numberOfLines={2}>
            {fill(s.hikeOn, { trail: trailName })}
          </Text>
          <ForecastChip destinationId={destinationId} />
          {extra}
        </>
      }
    />
  );
}

const styles = StyleSheet.create({
  progress: {
    gap: 6,
  },
  track: {
    height: 12,
    borderRadius: 6,
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
  },
  bar: {
    height: '100%',
    borderRadius: 6,
  },
  numbers: {
    fontVariant: ['tabular-nums'],
  },
});
