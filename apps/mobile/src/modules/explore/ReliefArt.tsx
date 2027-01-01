import { memo, useState } from 'react';
import { Image, StyleSheet, Text, View, type ImageSourcePropType } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';
import { useTheme } from '../../settings/preferences';
import { TahakIcon } from '../../theme/TahakIcon';
import { textStyles as type } from '../../theme/typography';
import { RELIEF_IMAGES } from './reliefRegistry';

type RouteEntry = {
  /** Summit [x, y] in 640x480 viewBox space. */
  s: [number, number];
  /** Precomputed corner avoiding route and summit. */
  c: 'tl' | 'bl' | 'tr';
  /** Simplified OSM trails in 640x480 viewBox space. */
  t: { id: string; p: [number, number][] }[];
};

const RELIEF_ROUTES: Record<string, RouteEntry> = require('../../../assets/reliefRoutes.json');

type CachedRoutePaths = {
  trails: { id: string; d: string; start?: [number, number] }[];
  summit: [number, number];
};

const PATH_CACHE = new Map<string, CachedRoutePaths>();

function toPathD(points: readonly [number, number][]): string {
  if (points.length === 0) return '';
  let d = `M${points[0][0]} ${points[0][1]}`;
  for (let i = 1; i < points.length; i++) {
    d += ` L${points[i][0]} ${points[i][1]}`;
  }
  return d;
}

function getCachedRoutePaths(destinationId: string): CachedRoutePaths | null {
  const existing = PATH_CACHE.get(destinationId);
  if (existing) return existing;
  const data = RELIEF_ROUTES[destinationId];
  if (!data || data.t.length === 0) return null;
  const built: CachedRoutePaths = {
    trails: data.t.map((trail) => ({
      id: trail.id,
      d: toPathD(trail.p),
      start: trail.p[0],
    })),
    summit: data.s,
  };
  PATH_CACHE.set(destinationId, built);
  return built;
}

export function hasReliefArt(destinationId: string | null | undefined): destinationId is string {
  return Boolean(destinationId && RELIEF_IMAGES[destinationId] && RELIEF_ROUTES[destinationId]);
}

export const RouteOverlay = memo(function RouteOverlay({
  destinationId,
  selectedTrailId,
  strokeWidth = 5,
}: {
  destinationId: string;
  selectedTrailId?: string;
  strokeWidth?: number;
}) {
  const { colors: c, mode } = useTheme();
  const data = getCachedRoutePaths(destinationId);
  if (!data || data.trails.length === 0) return null;

  const casing = mode === 'night' ? '#160B03' : c.surface;
  const selIndex = Math.max(
    0,
    selectedTrailId ? data.trails.findIndex((t) => t.id === selectedTrailId) : 0,
  );
  const primary = data.trails[selIndex] ?? data.trails[0];
  const start = primary.start;
  const summit = data.summit;
  const w = strokeWidth;

  return (
    <Svg
      viewBox="0 0 640 480"
      preserveAspectRatio="xMidYMid slice"
      style={StyleSheet.absoluteFill}
      pointerEvents="none"
    >
      {data.trails.map((trail, i) => {
        if (i === selIndex) return null;
        return (
          <Path
            key={`${trail.id}-case`}
            d={trail.d}
            stroke={casing}
            strokeWidth={w + 1}
            opacity={0.85}
            fill="none"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        );
      })}
      {data.trails.map((trail, i) => {
        if (i === selIndex) return null;
        return (
          <Path
            key={`${trail.id}-line`}
            d={trail.d}
            stroke={c.trail}
            strokeWidth={w * 0.6}
            strokeDasharray="6 10"
            fill="none"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        );
      })}
      <Path
        d={primary.d}
        stroke={casing}
        strokeWidth={w + 5}
        fill="none"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <Path
        d={primary.d}
        stroke={c.trail}
        strokeWidth={w}
        fill="none"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {start ? (
        <>
          <Circle cx={start[0]} cy={start[1]} r={w * 1.9} fill={casing} />
          <Circle cx={start[0]} cy={start[1]} r={w * 1.1} fill={c.ink} />
        </>
      ) : null}
      <Circle cx={summit[0]} cy={summit[1]} r={w * 2.5} fill={c.trail} />
      <Circle cx={summit[0]} cy={summit[1]} r={w * 1.3} fill={casing} />
    </Svg>
  );
});

function photoSourceKey(source: ImageSourcePropType | undefined): string | number | null {
  if (!source) return null;
  if (typeof source === 'number') return source;
  if (typeof source === 'object' && !Array.isArray(source) && 'uri' in source) {
    return source.uri ?? null;
  }
  return null;
}

export const ReliefFrame = memo(function ReliefFrame({
  destinationId,
  selectedTrailId,
  aspectRatio = 4 / 3,
  height,
  borderRadius = 16,
  strokeWidth = 6,
  badge,
  photo,
  wideInset = false,
  compactInset = false,
}: {
  destinationId: string;
  selectedTrailId?: string;
  aspectRatio?: number;
  height?: number;
  borderRadius?: number;
  strokeWidth?: number;
  badge?: { label: string; kind: 'offline' | 'closed' | 'unclear' };
  photo?: { source: ImageSourcePropType; credit: string; license: string; cachedLocally?: boolean };
  wideInset?: boolean;
  compactInset?: boolean;
}) {
  const { colors: c, mode } = useTheme();
  const [failedKey, setFailedKey] = useState<string | number | null>(null);
  const currentKey = photoSourceKey(photo?.source);
  const showPhoto = Boolean(photo && currentKey !== null && failedKey !== currentKey);
  const images = RELIEF_IMAGES[destinationId];
  const route = RELIEF_ROUTES[destinationId];
  const land = mode === 'night' ? '#323F28' : '#D3DCB5';
  const corner = showPhoto ? 'tl' : (route?.c ?? 'tl');

  const cornerStyle =
    corner === 'bl'
      ? styles.cornerBL
      : corner === 'tr'
        ? styles.cornerTR
        : styles.cornerTL;

  const badgeBg = badge?.kind === 'offline' ? c.surface : c.butter;
  const badgeFg = badge?.kind === 'offline' ? c.ink : c.onButter;
  const insetWidth = wideInset ? 128 : compactInset ? 56 : 92;

  return (
    <View
      style={[
        styles.frame,
        { backgroundColor: land, borderRadius },
        height !== undefined ? { height } : { aspectRatio },
      ]}
    >
      {showPhoto && photo ? (
        <>
          <Image
            source={photo.source}
            style={StyleSheet.absoluteFill}
            resizeMode="cover"
            fadeDuration={photo.cachedLocally ? 0 : 120}
            onError={() => setFailedKey(currentKey)}
          />
          {images ? (
            <View
              style={[
                styles.inset,
                {
                  width: insetWidth,
                  right: compactInset ? 6 : 10,
                  bottom: compactInset ? 6 : 10,
                  borderRadius: compactInset ? 8 : 11,
                  backgroundColor: land,
                  borderColor: c.surface,
                },
              ]}
            >
              <Image
                source={mode === 'night' ? images.night : images.day}
                style={StyleSheet.absoluteFill}
                resizeMode="cover"
                fadeDuration={0}
              />
              <RouteOverlay
                destinationId={destinationId}
                selectedTrailId={selectedTrailId}
                strokeWidth={compactInset ? 12 : 9}
              />
            </View>
          ) : null}
        </>
      ) : (
        <>
          {images ? (
            <Image
              source={mode === 'night' ? images.night : images.day}
              style={StyleSheet.absoluteFill}
              resizeMode="cover"
              fadeDuration={0}
            />
          ) : null}
          <RouteOverlay
            destinationId={destinationId}
            selectedTrailId={selectedTrailId}
            strokeWidth={strokeWidth}
          />
        </>
      )}

      {badge ? (
        <View style={[styles.badge, cornerStyle, { backgroundColor: badgeBg }]}>
          <TahakIcon
            name={badge.kind === 'offline' ? 'saved' : 'alert'}
            size={14}
            color={badgeFg}
          />
          <Text numberOfLines={1} style={[type.labelStrong, { color: badgeFg }]}>
            {badge.label}
          </Text>
        </View>
      ) : null}
    </View>
  );
});

const styles = StyleSheet.create({
  frame: {
    width: '100%',
    overflow: 'hidden',
    position: 'relative',
  },
  inset: {
    position: 'absolute',
    right: 10,
    bottom: 10,
    aspectRatio: 4 / 3,
    borderRadius: 11,
    overflow: 'hidden',
    borderWidth: 2,
  },
  badge: {
    position: 'absolute',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    borderRadius: 9,
    paddingHorizontal: 8,
    paddingVertical: 4,
    maxWidth: '85%',
  },
  cornerTL: { left: 8, top: 8 },
  cornerBL: { left: 8, bottom: 8 },
  cornerTR: { right: 8, top: 8 },
});
