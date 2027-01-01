import type { ComponentType, ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useStrings, useTheme } from '../../settings/preferences';
import { focusTab } from '../../shell/navigation';
import { TahakIcon, type TahakIconName } from '../../theme/TahakIcon';
import { textStyles } from '../../theme/typography';
import { ModelDownloadCard } from './ModelDownloadCard';
import { useModelState } from './store';
import strings from './strings';

type GateOptions = {
  /** For the Hike sheet: only the download and what already works, and no link that leaves the Hike. */
  compact?: boolean;
};

/**
 * Explains the Assistant and offers its download until every model file is on the phone, then
 * renders its children. Wrap anything that needs the model in it.
 */
export function ModelGate({ children, compact = false }: { children: ReactNode } & GateOptions) {
  const state = useModelState();
  if (state.status === 'ready') return <>{children}</>;
  return <GateContent compact={compact} />;
}

function GateContent({ compact }: { compact: boolean }) {
  const { colors } = useTheme();
  const s = useStrings(strings);
  const insets = useSafeAreaInsets();
  const ink = { color: colors.ink };
  const muted = { color: colors.muted };
  const box = { backgroundColor: colors.surface, borderColor: colors.line };

  const examples: { icon: TahakIconName; question: string; from: string }[] = [
    { icon: 'water', question: s.exampleWater, from: s.exampleWaterFrom },
    { icon: 'tent', question: s.exampleCamp, from: s.exampleCampFrom },
    { icon: 'camera', question: s.examplePhoto, from: s.examplePhotoFrom },
  ];
  const facts: { icon: TahakIconName; title: string; body: string }[] = [
    { icon: 'shield', title: s.privateTitle, body: s.privateBody },
    { icon: 'guides', title: s.sourcesTitle, body: s.sourcesBody },
    { icon: 'alert', title: s.limitsTitle, body: s.limitsBody },
  ];

  return (
    <ScrollView
      style={{ backgroundColor: colors.page }}
      contentContainerStyle={[
        styles.content,
        { paddingLeft: 16 + insets.left, paddingRight: 16 + insets.right },
      ]}
    >
      <View style={styles.column}>
        <View style={styles.intro}>
          <Text accessibilityRole="header" style={[compact ? textStyles.heading : textStyles.title, ink]}>
            {s.gateTitle}
          </Text>
          {compact ? null : <Text style={[textStyles.body, muted]}>{s.gateBody}</Text>}
        </View>

        <ModelDownloadCard about={compact} />

        {compact ? null : (
          <>
            <View style={styles.section}>
              <Text accessibilityRole="header" style={[textStyles.heading, ink]}>
                {s.examplesTitle}
              </Text>
              {/* Samples, not buttons: nothing can answer them until the download is done. */}
              <View style={[styles.box, box]}>
                {examples.map(({ icon, question, from }, i) => (
                  <View
                    key={icon}
                    accessible
                    style={[
                      styles.row,
                      styles.exampleRow,
                      i > 0 ? { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.line } : null,
                    ]}
                  >
                    <TahakIcon name={icon} size={22} color={colors.onTint} />
                    <View style={styles.grow}>
                      <Text style={[textStyles.bodyStrong, ink]}>{question}</Text>
                      <Text style={[textStyles.label, muted]}>{from}</Text>
                    </View>
                  </View>
                ))}
              </View>
            </View>

            <View style={styles.section}>
              <Text accessibilityRole="header" style={[textStyles.heading, ink]}>
                {s.howTitle}
              </Text>
              {facts.map(({ icon, title, body }) => (
                <View key={icon} accessible style={[styles.row, styles.factRow]}>
                  <TahakIcon name={icon} size={22} color={colors.onTint} />
                  <View style={styles.grow}>
                    <Text style={[textStyles.bodyStrong, ink]}>{title}</Text>
                    <Text style={[textStyles.body, muted]}>{body}</Text>
                  </View>
                </View>
              ))}
            </View>
          </>
        )}

        <View style={[styles.now, { backgroundColor: colors.tint }]}>
          <Text accessibilityRole="header" style={[textStyles.bodyStrong, { color: colors.onTint }]}>
            {s.nowTitle}
          </Text>
          <Text style={[textStyles.body, { color: colors.onTint }]}>{s.nowBody}</Text>
          {compact ? null : (
            <Pressable
              accessibilityRole="button"
              onPress={() => focusTab('guides')}
              style={({ pressed }) => [styles.guides, box, { opacity: pressed ? 0.8 : 1 }]}
            >
              <TahakIcon name="guides" size={20} color={colors.ink} />
              <Text style={[textStyles.bodyStrong, styles.shrink, ink]}>{s.openGuides}</Text>
            </Pressable>
          )}
        </View>
      </View>
    </ScrollView>
  );
}

/** A screen that shows <ModelGate> until the model is ready, then the given screen. */
export function withModelGate<P extends object = Record<string, never>>(
  Screen: ComponentType<P>,
  options: GateOptions = {},
): ComponentType<P> {
  function GatedScreen(props: P) {
    return (
      <ModelGate {...options}>
        <Screen {...props} />
      </ModelGate>
    );
  }
  GatedScreen.displayName = `withModelGate(${Screen.displayName ?? Screen.name ?? 'Screen'})`;
  return GatedScreen;
}

const styles = StyleSheet.create({
  content: {
    paddingTop: 8,
    paddingBottom: 24,
  },
  // Full width on phones, a centered reading column on tablets, foldables and landscape.
  column: {
    width: '100%',
    maxWidth: 640,
    alignSelf: 'center',
    gap: 20,
  },
  intro: {
    gap: 6,
  },
  section: {
    gap: 10,
  },
  box: {
    borderWidth: 1,
    borderRadius: 16,
    paddingHorizontal: 14,
  },
  row: {
    flexDirection: 'row',
    gap: 12,
  },
  exampleRow: {
    alignItems: 'center',
    paddingVertical: 12,
  },
  factRow: {
    alignItems: 'flex-start',
    paddingHorizontal: 14,
  },
  grow: {
    flex: 1,
    gap: 2,
  },
  shrink: {
    flexShrink: 1,
  },
  now: {
    borderRadius: 16,
    padding: 14,
    gap: 8,
  },
  guides: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    minHeight: 48,
    marginTop: 4,
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 14,
    borderWidth: 1,
  },
});
