import { Image, type ImageSourcePropType } from 'react-native';

import { useTheme } from '../settings/preferences';

const MARK_DAY: ImageSourcePropType = require('../../assets/tahak-mark-day.png');
const MARK_NIGHT: ImageSourcePropType = require('../../assets/tahak-mark-night.png');

/** The Tahak mountain mark shown at the start-left of every page title. */
export function TahakMark({ size = 20 }: { size?: number }) {
  const { mode } = useTheme();
  return (
    <Image
      source={mode === 'night' ? MARK_NIGHT : MARK_DAY}
      style={{ width: size, height: size }}
      resizeMode="contain"
      accessibilityElementsHidden
      importantForAccessibility="no"
    />
  );
}
