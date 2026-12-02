import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { Marker } from '@maplibre/maplibre-react-native';
import { useEffect, useState } from 'react';
import { Animated, Image, StyleSheet, View } from 'react-native';

import { useStrings, useTheme } from '../../../settings/preferences';
import { fill, formatDistance } from '../format';
import type { Memory } from '../memories/memory';
import strings from '../strings';

/**
 * Memories on the map: round photo thumbnails with a light ring, sitting on the spot where
 * they were taken (Mobbin: Polarsteps, WHOOP, AllTrails route maps). A video carries a small
 * play badge. The one being shown in a replay grows and takes the Trail orange ring; a newly
 * pinned Memory drops onto the map with a short spring. Taps go through the Marker's own
 * onPress: on Android a Pressable inside a Marker never gets them.
 */
export function MemoryPins({
  memories,
  activeId = null,
  droppedId = null,
  onPress,
}: {
  memories: readonly Memory[];
  activeId?: string | null;
  droppedId?: string | null;
  onPress?: (memory: Memory) => void;
}) {
  return (
    <>
      {memories.map((memory) => (
        <Marker
          key={memory.id}
          id={`memory-${memory.id}`}
          lngLat={[memory.longitude, memory.latitude]}
          anchor="center"
          onPress={onPress ? () => onPress(memory) : undefined}
        >
          <MemoryPin
            memory={memory}
            active={memory.id === activeId}
            dropped={memory.id === droppedId}
            pressable={!!onPress}
          />
        </Marker>
      ))}
    </>
  );
}

const PIN = 44;
const PIN_ACTIVE = 58;

function MemoryPin({
  memory,
  active,
  dropped,
  pressable,
}: {
  memory: Memory;
  active: boolean;
  dropped: boolean;
  pressable: boolean;
}) {
  const s = useStrings(strings);
  const { colors } = useTheme();
  const size = active ? PIN_ACTIVE : PIN;
  const [drop] = useState(() => new Animated.Value(dropped ? 0 : 1));

  useEffect(() => {
    if (!dropped) return;
    drop.setValue(0);
    Animated.spring(drop, {
      toValue: 1,
      friction: 5,
      tension: 110,
      useNativeDriver: true,
    }).start();
  }, [drop, dropped]);

  const label = fill(memory.kind === 'photo' ? s.memoryPhotoPin : s.memoryVideoPin, {
    distance: formatDistance(memory.distanceM),
  });
  return (
    <Animated.View
      accessible
      accessibilityRole={pressable ? 'button' : 'image'}
      accessibilityLabel={label}
      style={[
        styles.container,
        {
          width: size,
          height: size,
          opacity: drop.interpolate({ inputRange: [0, 0.35, 1], outputRange: [0, 1, 1] }),
          transform: [
            { translateY: drop.interpolate({ inputRange: [0, 1], outputRange: [-32, 0] }) },
            { scale: drop.interpolate({ inputRange: [0, 1], outputRange: [0.35, 1] }) },
          ],
        },
      ]}
    >
      <View
        style={[
          styles.pin,
          {
            borderRadius: size / 2,
            borderColor: active ? colors.trail : colors.surface,
            backgroundColor: colors.primary,
          },
        ]}
      >
        {memory.thumbnailUri ? (
          <Image source={{ uri: memory.thumbnailUri }} style={styles.image} />
        ) : (
          <MaterialCommunityIcons name="play" size={22} color={colors.onPrimary} />
        )}
      </View>
      {memory.kind === 'video' && memory.thumbnailUri ? (
        <View style={[styles.badge, { backgroundColor: colors.primary, borderColor: colors.surface }]}>
          <MaterialCommunityIcons name="play" size={11} color={colors.onPrimary} />
        </View>
      ) : null}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  container: {
    overflow: 'visible',
  },
  pin: {
    flex: 1,
    borderWidth: 3,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    elevation: 4,
    shadowColor: '#000000',
    shadowOpacity: 0.25,
    shadowRadius: 4,
    shadowOffset: { width: 0, height: 2 },
  },
  image: {
    ...StyleSheet.absoluteFill,
  },
  badge: {
    position: 'absolute',
    right: -2,
    bottom: -2,
    width: 18,
    height: 18,
    borderRadius: 9,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
