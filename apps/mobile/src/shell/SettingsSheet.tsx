import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import shellStrings from '../i18n/shell.strings';
import type { Language } from '../i18n/types';
import { usePreferences, useStrings, useTheme } from '../settings/preferences';
import type { ThemeMode } from '../theme/tokens';
import { textStyles } from '../theme/typography';

type Option<T extends string> = { value: T; label: string };

export function Segmented<T extends string>({
  options,
  selected,
  onSelect,
}: {
  options: Option<T>[];
  selected: T;
  onSelect: (value: T) => void;
}) {
  const { colors } = useTheme();
  return (
    <View accessibilityRole="radiogroup" style={[styles.segmented, { backgroundColor: colors.tint }]}>
      {options.map((option) => {
        const isSelected = option.value === selected;
        return (
          <Pressable
            key={option.value}
            accessibilityRole="radio"
            accessibilityState={{ checked: isSelected }}
            onPress={() => onSelect(option.value)}
            style={[
              styles.segment,
              isSelected && { backgroundColor: colors.surface, borderColor: colors.line },
            ]}
          >
            <Text style={[textStyles.bodyStrong, { color: colors.onTint }]}>{option.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/** Theme, language and simulation mode. All apply immediately and are remembered. */
export function SettingsSheet({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const { colors } = useTheme();
  const s = useStrings(shellStrings);
  const { themeMode, setThemeMode, language, setLanguage, simulationMode, setSimulationMode } = usePreferences();
  const insets = useSafeAreaInsets();

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={s.close}
        style={[styles.scrim, { backgroundColor: colors.scrim }]}
        onPress={onClose}
      />
      <View
        style={[
          styles.sheet,
          { backgroundColor: colors.surface, paddingBottom: 16 + insets.bottom },
        ]}
      >
        <Text style={[textStyles.title, { color: colors.ink }]}>{s.settingsTitle}</Text>

        <Text style={[textStyles.labelStrong, styles.sectionLabel, { color: colors.muted }]}>{s.themeHeading}</Text>
        <Segmented<ThemeMode>
          options={[
            { value: 'day', label: s.themeDay },
            { value: 'night', label: s.themeNight },
          ]}
          selected={themeMode}
          onSelect={setThemeMode}
        />

        <Text style={[textStyles.labelStrong, styles.sectionLabel, { color: colors.muted }]}>{s.languageHeading}</Text>
        <Segmented<Language>
          options={[
            { value: 'en', label: s.languageEnglish },
            { value: 'fil', label: s.languageFilipino },
          ]}
          selected={language}
          onSelect={setLanguage}
        />

        <Text style={[textStyles.labelStrong, styles.sectionLabel, { color: colors.muted }]}>{s.simulationHeading}</Text>
        <Segmented<'off' | 'on'>
          options={[
            { value: 'off', label: s.simulationOff },
            { value: 'on', label: s.simulationOn },
          ]}
          selected={simulationMode ? 'on' : 'off'}
          onSelect={(value) => setSimulationMode(value === 'on')}
        />
        <Text style={[textStyles.label, styles.hint, { color: colors.muted }]}>{s.simulationHint}</Text>

        <Pressable
          accessibilityRole="button"
          onPress={onClose}
          style={[styles.closeButton, { backgroundColor: colors.primary }]}
        >
          <Text style={[textStyles.bodyStrong, { color: colors.onPrimary }]}>{s.close}</Text>
        </Pressable>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  scrim: {
    flex: 1,
  },
  sheet: {
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    paddingHorizontal: 16,
    paddingTop: 20,
  },
  sectionLabel: {
    marginTop: 20,
    marginBottom: 8,
  },
  hint: {
    marginTop: 6,
  },
  segmented: {
    flexDirection: 'row',
    borderRadius: 12,
    padding: 4,
    gap: 4,
  },
  segment: {
    flex: 1,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 9,
    borderWidth: 1,
    borderColor: 'transparent',
  },
  closeButton: {
    marginTop: 24,
    minHeight: 52,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
