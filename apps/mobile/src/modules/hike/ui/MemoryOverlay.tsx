import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import type { ReactNode } from 'react';
import { StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';

import { textStyles } from '../../../theme/typography';
import { formatDistance } from '../format';
import type { IconName } from './parts';

// Overlays drawn on top of a Memory's photo or video. They sit on the media, not on the app
// theme, so they are always white on a dark scrim, in day and night alike (Mobbin: Snapchat's
// caption bar, How We Feel's "Caption this moment", adidas Running and Tonal's stats stamp).
// Never red (ADR 0004).

export const OVERLAY_INK = '#FFFFFF';
export const OVERLAY_SCRIM = 'rgba(0, 0, 0, 0.55)';
export const CAPTION_PLACEHOLDER = 'rgba(255, 255, 255, 0.7)';
export const CAPTION_TOP_FRACTION = 0.18;
export const CAPTION_BOTTOM_FRACTION = 0.72;
export const CAPTION_SLIDE_MS = 150;
const TEXT_SHADOW = 'rgba(0, 0, 0, 0.75)';

/** The Snapchat-style caption: one full-width dark bar with centred white text. */
export function CaptionBar({
  caption,
  style,
  children,
}: {
  caption?: string;
  style?: StyleProp<ViewStyle>;
  /** In place of the text (the caption field while editing). */
  children?: ReactNode;
}) {
  if (!caption && !children) return null;
  return (
    <View style={[styles.bar, { backgroundColor: OVERLAY_SCRIM }, style]}>
      {children ?? (
        <Text numberOfLines={2} style={[textStyles.heading, styles.barText]}>
          {caption}
        </Text>
      )}
    </View>
  );
}

/**
 * The automatic trail stamp, bottom-left over the media: where (the nearest Waypoint, else the
 * Trail) and, with icons, how far into the Hike, the elevation and the time.
 */
export function MemoryStamp({
  title,
  distanceM,
  elevationM,
  time,
  style,
}: {
  title?: string;
  distanceM: number;
  elevationM?: number;
  time: string;
  style?: StyleProp<ViewStyle>;
}) {
  const items: { icon: IconName; text: string }[] = [
    { icon: 'map-marker-distance', text: formatDistance(distanceM) },
    ...(typeof elevationM === 'number' ? [{ icon: 'image-filter-hdr' as const, text: `${Math.round(elevationM)} m` }] : []),
    ...(time ? [{ icon: 'clock-outline' as const, text: time }] : []),
  ];
  return (
    <View style={[styles.stamp, style]} pointerEvents="none">
      {title ? (
        <Text numberOfLines={1} style={[textStyles.labelStrong, styles.stampTitle]}>
          {title}
        </Text>
      ) : null}
      <View style={styles.stampRow}>
        {items.map((item) => (
          <View key={item.icon} style={styles.stampItem}>
            <MaterialCommunityIcons name={item.icon} size={13} color={OVERLAY_INK} />
            <Text style={[textStyles.label, styles.stampText]}>{item.text}</Text>
          </View>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    paddingHorizontal: 16,
    paddingVertical: 10,
    minHeight: 44,
    justifyContent: 'center',
  },
  barText: {
    color: OVERLAY_INK,
    textAlign: 'center',
  },
  stamp: {
    gap: 2,
  },
  stampTitle: {
    color: OVERLAY_INK,
    textShadowColor: TEXT_SHADOW,
    textShadowRadius: 4,
    textShadowOffset: { width: 0, height: 1 },
  },
  stampRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  stampItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
  },
  stampText: {
    color: OVERLAY_INK,
    fontSize: 12,
    lineHeight: 15,
    fontVariant: ['tabular-nums'],
    textShadowColor: TEXT_SHADOW,
    textShadowRadius: 4,
    textShadowOffset: { width: 0, height: 1 },
  },
});
