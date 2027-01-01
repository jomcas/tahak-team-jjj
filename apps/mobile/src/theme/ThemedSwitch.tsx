import { Switch } from 'react-native';

import { useTheme } from '../settings/preferences';
import { switchColors } from './tokens';

/** The app's on/off switch, readable on a card by day and by night. */
export function ThemedSwitch({
  label,
  value,
  onValueChange,
}: {
  label: string;
  value: boolean;
  onValueChange: (value: boolean) => void;
}) {
  const { mode } = useTheme();
  const { thumb, track } = switchColors(mode, value);
  return (
    <Switch
      accessibilityLabel={label}
      value={value}
      onValueChange={onValueChange}
      trackColor={track}
      thumbColor={thumb}
    />
  );
}
