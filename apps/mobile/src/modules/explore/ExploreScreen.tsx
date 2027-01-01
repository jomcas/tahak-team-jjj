import { FirstHike } from '../first-launch/FirstHike';
import { readPlan } from '../first-launch/planStore';
import { planTrail, type Plan } from '../first-launch/plan';
import tourStrings from '../first-launch/strings';
import { dayLabel } from '../first-launch/TourUI';
import { requestMap } from '../hike/hikeStore';
import { TahakIcon } from '../../theme/TahakIcon';
import { textStyles } from '../../theme/typography';
import { focusTab } from '../../shell/navigation';
import type { TabParamList } from '../../shell/tabs';
import { useIsFocused, useRoute, type RouteProp } from '@react-navigation/native';
import { useCallback, useEffect, useState } from 'react';
import { Modal, Pressable, Text, BackHandler, StyleSheet, View, Keyboard } from 'react-native';
import { usePreferences, useTheme, useStrings } from '../../settings/preferences';
import { DestinationList, useExploreDirectory } from './DestinationList';
import { DestinationScreen } from './DestinationScreen';
import type { MountainEntry } from './mountainQuery';

export function ExploreScreen() {
  const { params } = useRoute<RouteProp<TabParamList, 'explore'>>();
  const source = useExploreDirectory();
  const [plan, setPlan] = useState<Plan | null>(null);
  const [tour, setTour] = useState(false);
  const labels = useStrings(tourStrings);
  useEffect(() => {
    let live = true;
    if (!tour)
      void readPlan()
        .then((p) => {
          if (live) setPlan(p);
        })
        .catch(() => {});
    return () => {
      live = false;
    };
  }, [tour]);
  const planned = source.directory?.entries.find((e) => e.mountain.id === plan?.mountainId);
  const [picked, setOpen] = useState<MountainEntry | null>(null);
  // Counts up each time "See saved maps" is tapped, so the list starts over with that filter.
  const [savedView, setSavedView] = useState(0);
  const [preset, setPreset] = useState(params?.firstHikes);
  if (params?.firstHikes && params.firstHikes !== preset) {
    setPreset(params.firstHikes);
    setSavedView(0);
    setOpen(null);
  }
  const open = picked
    ? (source.directory?.entries.find((e) => e.mountain.id === picked.mountain.id) ?? picked)
    : null;
  const focused = useIsFocused();
  const { colors } = useTheme();
  const { language } = usePreferences();
  const planLine =
    plan && [planned?.mountain.name, plan.date && dayLabel(plan.date, language)].filter(Boolean).join(' · ');
  useEffect(() => {
    if (!focused || !open) return;
    const handler = BackHandler.addEventListener('hardwareBackPress', () => {
      setOpen(null);
      return true;
    });
    return () => handler.remove();
  }, [open, focused]);

  const openPlannedHike = () => {
    if (!plan) {
      setTour(true);
      return;
    }
    const destId = planned?.mountain.destinationId ?? planned?.destination?.id;
    const trail = planTrail(planned, plan);
    if (planned?.downloaded && destId && trail) {
      Keyboard.dismiss();
      requestMap({ destinationId: destId, trailId: trail.id, start: false });
      focusTab('hike');
      return;
    }
    if (planned) {
      Keyboard.dismiss();
      setOpen(planned);
      return;
    }
    setTour(true);
  };

  const planStrip = (
    <View
      style={[
        styles.entryWrap,
        { backgroundColor: plan ? colors.tint : colors.surface, borderColor: plan ? colors.tint : colors.line },
      ]}
    >
      <Pressable
        accessibilityRole="button"
        onPress={openPlannedHike}
        style={({ pressed }) => [styles.entryMain, { opacity: pressed ? 0.72 : 1 }]}
      >
        <TahakIcon name={plan ? 'flag' : 'boot'} size={20} color={colors.onTint} />
        <Text numberOfLines={2} style={[textStyles.bodyStrong, { color: colors.onTint, flex: 1 }]}>
          {planLine ? (
            <>
              <Text style={[textStyles.label, { color: colors.onTint }]}>{labels.next}  </Text>
              {planLine}
            </>
          ) : (
            plan ? labels.next : labels.tour
          )}
        </Text>
        <TahakIcon name={plan && planned?.downloaded ? 'map' : 'next'} size={18} color={colors.onTint} />
      </Pressable>
      {plan ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={labels.edit}
          onPress={() => setTour(true)}
          style={({ pressed }) => [
            styles.entryEdit,
            { borderLeftColor: colors.line, opacity: pressed ? 0.72 : 1 },
          ]}
        >
          <TahakIcon name="sliders" size={18} color={colors.onTint} />
        </Pressable>
      ) : null}
    </View>
  );

  const handleOpen = useCallback((entry: MountainEntry) => {
    Keyboard.dismiss();
    setOpen(entry);
  }, []);

  return (
    <View style={{ flex: 1 }}>
      <View
        style={{ flex: 1 }}
        accessibilityElementsHidden={!!open}
        importantForAccessibility={open ? 'no-hide-descendants' : 'auto'}
      >
        {tour && (
          <Modal visible animationType="slide" onRequestClose={() => setTour(false)}>
            <FirstHike
              initial={plan}
              onClose={(tab) => {
                setTour(false);
                if (tab === 'hike') focusTab(tab);
              }}
            />
          </Modal>
        )}
        <DestinationList
          key={[preset ?? 0, savedView].join('-')}
          gallery
          browseBanner={planStrip}
          source={source}
          first={!!preset && !savedView}
          savedOnly={savedView > 0}
          onOpen={handleOpen}
        />
      </View>
      {open ? (
        <View style={[StyleSheet.absoluteFill, { backgroundColor: colors.page }]}>
          <DestinationScreen
            entry={open}
            onBack={() => setOpen(null)}
            onShowSaved={
              source.directory?.entries.some((e) => e.downloaded)
                ? () => {
                    setSavedView((n) => n + 1);
                    setOpen(null);
                  }
                : undefined
            }
          />
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  entryWrap: {
    flexDirection: 'row',
    alignItems: 'stretch',
    minHeight: 44,
    borderRadius: 12,
    borderWidth: 1,
    marginTop: 4,
    marginBottom: 14,
    overflow: 'hidden',
  },
  entryMain: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  entryEdit: {
    minWidth: 44,
    alignItems: 'center',
    justifyContent: 'center',
    borderLeftWidth: StyleSheet.hairlineWidth,
  },
});
