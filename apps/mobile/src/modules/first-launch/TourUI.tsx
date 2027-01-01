import { useEffect, useState, type ReactNode } from 'react';
import { AccessibilityInfo, Animated, Pressable, Text, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { useTheme } from '../../settings/preferences';
import { textStyles as type } from '../../theme/typography';
import type { Language } from '../../i18n/types';
import { TahakIcon, type TahakIconName } from '../../theme/TahakIcon';

/** Centered reading column: full width on phones, capped on tablets, foldables and landscape. */
export const column = { width: '100%', maxWidth: 640, alignSelf: 'center' } as const;

const dayFormats: Partial<Record<Language, Intl.DateTimeFormat>> = {};
/** A stored plan date (YYYY-MM-DD) for people: "Mon, Dec 28". */
export function dayLabel(date: string, language: Language) {
  const format = (dayFormats[language] ??= new Intl.DateTimeFormat(language === 'en' ? 'en-PH' : 'fil-PH', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
  }));
  return format.format(new Date(date + 'T12:00:00'));
}

export function Action({
  label,
  detail,
  icon,
  onPress,
  quiet = false,
  selected = false,
  disabled = false,
}: {
  label: string;
  /** Second line. Turns the button into a left-aligned option row. */
  detail?: string;
  icon?: TahakIconName;
  onPress: () => void;
  quiet?: boolean;
  selected?: boolean;
  disabled?: boolean;
}) {
  const { colors: c } = useTheme();
  const color = quiet ? c.ink : c.onPrimary;
  // "Next" points onward, so it follows the label; every other icon leads it.
  const trailing = icon === 'next';
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected, disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => ({
        opacity: pressed || disabled ? 0.65 : 1,
        backgroundColor: quiet ? (selected ? c.tint : c.surface) : c.primary,
        borderWidth: 1,
        borderColor: quiet && !selected ? c.line : c.primary,
        borderRadius: 16,
        paddingHorizontal: 14,
        paddingVertical: 13,
        minHeight: 52,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 9,
      })}
    >
      {icon && !trailing && <TahakIcon name={icon} color={color} size={22} />}
      {detail ? (
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={[type.bodyStrong, { color }]}>{label}</Text>
          <Text style={[type.label, { color: quiet ? c.muted : color, fontVariant: ['tabular-nums'] }]}>
            {detail}
          </Text>
        </View>
      ) : (
        <Text style={[type.bodyStrong, { color, flexShrink: 1, textAlign: 'center' }]}>{label}</Text>
      )}
      {trailing && <TahakIcon name="next" color={color} size={20} />}
      {selected && (
        // A plain check: the bookmark icon means "saved on this phone" elsewhere.
        <Svg width={18} height={18} viewBox="0 0 24 24">
          <Path
            d="M5 12.5L10 17.5L19.5 7"
            stroke={color}
            strokeWidth={2.5}
            strokeLinecap="round"
            strokeLinejoin="round"
            fill="none"
          />
        </Svg>
      )}
    </Pressable>
  );
}
export function Copy({ children, title = false }: { children: ReactNode; title?: boolean }) {
  const { colors: c } = useTheme();
  return (
    <Text
      accessibilityRole={title ? 'header' : undefined}
      style={[title ? type.title : type.body, { color: title ? c.ink : c.muted }]}
    >
      {children}
    </Text>
  );
}
/** A section heading inside a stage, one step below the stage's own title. */
export function Heading({ children }: { children: ReactNode }) {
  const { colors: c } = useTheme();
  return (
    <Text accessibilityRole="header" style={[type.heading, { color: c.ink, marginTop: 6 }]}>
      {children}
    </Text>
  );
}
export function useMotion() {
  const [enabled, set] = useState(false);
  useEffect(() => {
    let alive = true;
    void AccessibilityInfo.isReduceMotionEnabled().then((v) => {
      if (alive) set(!v);
    });
    const sub = AccessibilityInfo.addEventListener('reduceMotionChanged', (v) => set(!v));
    return () => {
      alive = false;
      sub.remove();
    };
  }, []);
  return enabled;
}
export function Enter({ children, enabled }: { children: ReactNode; enabled: boolean }) {
  const [v] = useState(() => new Animated.Value(enabled ? 0 : 1));
  useEffect(() => {
    if (!enabled) {
      v.setValue(1);
      return;
    }
    const anim = Animated.timing(v, { toValue: 1, duration: 320, useNativeDriver: true });
    anim.start();
    return () => anim.stop();
  }, [v, enabled]);
  return (
    <Animated.View
      style={{
        flex: 1,
        opacity: v,
        transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [16, 0] }) }],
      }}
    >
      {children}
    </Animated.View>
  );
}
export function Steps({ at, count }: { at: number; count: number }) {
  const { colors: c } = useTheme();
  return (
    <View
      accessible
      accessibilityRole="progressbar"
      accessibilityValue={{ min: 0, max: count, now: at + 1 }}
      style={{ flexDirection: 'row', gap: 4, flex: 1 }}
    >
      {Array.from({ length: count }, (_, i) => (
        <View
          key={i}
          style={{ height: 4, flex: 1, borderRadius: 3, backgroundColor: i <= at ? c.trail : c.line }}
        />
      ))}
    </View>
  );
}
