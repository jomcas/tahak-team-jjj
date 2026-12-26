import { Text, View } from 'react-native';
import Svg, { Path, Polyline, Polygon, Circle } from 'react-native-svg';
import { useTheme, useStrings } from '../../settings/preferences';
import { textStyles } from '../../theme/typography';
import { TahakIcon } from '../../theme/TahakIcon';
import type { TrailPreview } from '../destination-pack';
import { trailKey, trailStars, type Awards } from '../stars';
import strings from './strings';
import { fill } from './format';

// The directory has cumulative ascent, not a DEM. These silhouettes are illustrations.
export function Ridge({ trail, wide = false, pass = false }: { trail: TrailPreview; wide?: boolean; pass?: boolean }) {
  const { colors: c } = useTheme();
  const color = pass ? c.onTint : c.trail;
  const rise = Math.min(53, 26 + (trail.ascentM ?? 0) / 32);
  const phase = trail.distanceM / 130;
  const points = Array.from({ length: 23 }, (_, i) => {
    const t = i / 22;
    const y = 58 - rise * t + Math.sin(t * Math.PI) * (Math.sin(phase + i * 1.9) * 4 + Math.cos(i * 0.8) * 6);
    return `${i * 14},${y}`;
  }).join(' ');
  return (
    <Svg
      width={wide ? '100%' : pass ? 88 : 52}
      height={wide ? 76 : pass ? 30 : 24}
      viewBox="0 0 308 66"
      preserveAspectRatio="none"
    >
      {wide ? <Path d="M0 12H308 M0 34H308 M0 56H308" stroke={c.line} strokeDasharray="4 4" /> : null}
      <Polygon points={`0,66 ${points} 308,66`} fill={color} opacity={0.18} />
      <Polyline points={points} stroke={color} fill="none" strokeLinejoin="round" strokeWidth={wide ? 2.5 : 5} />
    </Svg>
  );
}
export function Topography({ height = 124 }: { height?: number }) {
  const { colors: c } = useTheme();
  return (
    <Svg width="100%" height={height} viewBox="0 0 340 124" preserveAspectRatio="xMidYMid slice">
      <Path d="M0 0H340V124H0Z" fill={c.tint} />
      {[0, 1, 2].map((k) =>
        Array.from({ length: 11 }, (_, i) => (
          <Path
            key={i}
            transform={`translate(${[10, 241, 138][k]} ${[22, 46, 156][k]}) rotate(${k * 46 - 18}) scale(${0.27 + i * 0.16})`}
            d="M-82 3C-76 -25 -37 -23 -16 -41S25 -54 36 -33S89 -20 76 7S40 19 22 42S-10 38 -28 29S-86 39 -82 3Z"
            stroke={c.onTint}
            opacity={i % 4 === 0 ? 0.32 : 0.16}
            strokeWidth={1}
            fill="none"
          />
        )),
      )}
      <Path
        d="M-8 117L38 96L57 99L97 70L126 83L145 75L158 78L189 52L199 58L243 24L266 50L279 45L314 74L349 65V130H-8Z"
        fill={c.primary}
        opacity={0.22}
      />
      <Path
        d="M-8 117L38 96L57 99L97 70L126 83L145 75L158 78L189 52L199 58L243 24L266 50L279 45L314 74L349 65"
        stroke={c.onTint}
        strokeWidth={2}
        fill="none"
      />
      <Path
        d="M54 124Q104 103 142 101T181 82L173 78L204 66L197 62L243 24"
        stroke={c.trail}
        strokeWidth={3}
        fill="none"
        strokeLinejoin="round"
      />
      <Circle cx={243} cy={24} r={5} strokeWidth={2} stroke={c.trail} fill={c.surface} />
    </Svg>
  );
}
export function StarPill({
  trail,
  destinationId,
  awards,
  estimate,
}: {
  trail?: TrailPreview;
  destinationId: string | null;
  awards: Awards;
  estimate?: number | null;
}) {
  const { colors: c } = useTheme();
  const s = useStrings(strings);
  const earned = trail && destinationId ? awards[trailKey(destinationId, trail.id)] : undefined;
  const value =
    earned?.value ?? (trail ? trailStars(trail.distanceM, trail.ascentM) : estimate ? Math.ceil(estimate / 2) : 0);
  if (!value) return null;
  const color = earned ? c.onTint : trail ? c.onPeach : c.muted;
  return (
    <View
      accessible
      accessibilityLabel={fill(earned ? s.awarded : trail ? s.worth : s.estimatedStars, { n: value })}
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: 3,
        borderRadius: 16,
        backgroundColor: earned ? c.tint : trail ? c.peach : c.surface,
        paddingHorizontal: 7,
        paddingVertical: 2,
      }}
    >
      {earned ? <TahakIcon name="saved" color={color} size={14} /> : null}
      {!trail ? <Text style={[textStyles.label, { color }]}>{s.estimate}</Text> : null}
      <TahakIcon name="star" size={13} color={trail ? c.trail : color} />
      <Text style={[textStyles.labelStrong, { color, fontVariant: ['tabular-nums'] }]}>{value}</Text>
    </View>
  );
}
