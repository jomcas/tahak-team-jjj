import * as SplashScreen from 'expo-splash-screen';
import { useEffect, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, StyleSheet, useWindowDimensions } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { palettes } from '../../theme/tokens';

// Keep the native mountain visible while React mounts.
void SplashScreen.preventAutoHideAsync().catch(() => {});
SplashScreen.setOptions({ duration: 0, fade: false });

const markSize = 96;
// The wordmark's viewBox, the same size as assets/tahak-wordmark-day.png.
const WORDMARK_WIDTH = 1116;
const WORDMARK_HEIGHT = 244;
// Where the 192x192 mountain mark lands: as tall as the letters (y 8 to 236), between the H and the K.
const secondAOffset = 178 / WORDMARK_WIDTH;
const secondABoxScale = 271.3 / WORDMARK_HEIGHT;
/** Keeps a margin in narrow split-screen windows and gives tablets a wordmark with some presence. */
const wordmarkWidth = (windowWidth: number) => (windowWidth >= 600 ? 288 : Math.min(224, windowWidth - 64));

// Vector copy of assets/tahak-mark-day.png (192x192) so frame 0 renders synchronously with no blank flash.
const MARK_PATH =
  'M96 15.3 L188 176.7 L122.2 176.7 L96 138.5 L69.8 176.7 L4 176.7 L66.3 114.7 L82.9 130.7 L106.3 95.3 L157.2 136.4 L106.3 70.9 L82.6 107.3 L67.7 93.5 L22.7 143.8 Z';

// Vector copies of T, A, H, K from assets/tahak-wordmark-day.png (1116x244) so the
// wordmark reveals synchronously without waiting on Android's asynchronous PNG decoder.
const WORDMARK_LETTERS = [
  'M8 9 L176 9 L176 62 L120 62 L120 236 L59 236 L59 62 L8 62 Z',
  'M247 9 L283 9 L384 236 L320 236 L306.2 203 L217.8 203 L203 236 L135 236 Z M285.4 157 L240.1 157 L263.6 108.6 Z',
  'M393 8 L454 8 L454 92 L533 92 L533 8 L594 8 L594 236 L533 236 L533 146 L454 146 L454 236 L393 236 Z',
  'M877 8 L938 8 L938 101 L1021 8 L1098 8 L1004 115 L1106 236 L1027 236 L938 138 L938 236 L877 236 Z',
] as const;

const MARK_COLOR = '#353F2A';

/** A single cold-start transition. Navigation and the first-launch check run underneath. */
export function LaunchSplash() {
  const wordWidth = wordmarkWidth(useWindowDimensions().width);
  const wordHeight = (wordWidth * WORDMARK_HEIGHT) / WORDMARK_WIDTH;
  const destinationX = wordWidth * secondAOffset;
  const destinationScale = (wordHeight * secondABoxScale) / markSize;
  const [progress] = useState(() => new Animated.Value(0));
  const [animate, setAnimate] = useState(false);
  const [done, setDone] = useState(false);

  useEffect(() => {
    if (done || animate) return;
    let live = true;
    const skip = () => {
      if (!live) return;
      SplashScreen.hide();
      setDone(true);
    };
    void AccessibilityInfo.isReduceMotionEnabled().then((reduce) => {
      if (reduce) skip();
      else if (live) setAnimate(true);
    }, skip);
    // Even a stalled accessibility callback must never block access to the app.
    const fallback = setTimeout(skip, 2000);
    return () => {
      live = false;
      clearTimeout(fallback);
    };
  }, [done, animate]);

  useEffect(() => {
    if (done || !animate) return;
    let live = true;
    let reveal: Animated.CompositeAnimation | undefined;
    // Wait one frame so the centered mark is committed before hiding the native splash.
    const frame = requestAnimationFrame(() => {
      SplashScreen.hide();
      reveal = Animated.timing(progress, {
        toValue: 1,
        duration: 1100,
        easing: Easing.linear,
        useNativeDriver: true,
      });
      reveal.start(() => {
        if (live) setDone(true);
      });
    });
    return () => {
      live = false;
      cancelAnimationFrame(frame);
      reveal?.stop();
    };
  }, [done, animate, progress]);

  if (done) return null;
  const move = (from: number, to: number) =>
    progress.interpolate({
      inputRange: [0, 0.08, 0.2, 0.34, 0.48, 1],
      outputRange: [from, from, from + (to - from) * 0.24, from + (to - from) * 0.86, to, to],
    });
  return (
    <Animated.View
      accessible={false}
      importantForAccessibility="no-hide-descendants"
      accessibilityElementsHidden
      style={[
        StyleSheet.absoluteFill,
        {
          backgroundColor: palettes.day.page,
          alignItems: 'center',
          justifyContent: 'center',
          opacity: progress.interpolate({ inputRange: [0, 0.8, 1], outputRange: [1, 1, 0] }),
        },
      ]}
    >
      <Animated.View
        style={{
          width: wordWidth,
          height: wordHeight,
          opacity: progress.interpolate({ inputRange: [0, 0.36, 0.58, 1], outputRange: [0, 0, 1, 1] }),
          transform: [
            {
              scale: progress.interpolate({
                inputRange: [0, 0.36, 0.58, 1],
                outputRange: [0.97, 0.97, 1, 1],
              }),
            },
          ],
        }}
      >
        <Svg width={wordWidth} height={wordHeight} viewBox={`0 0 ${WORDMARK_WIDTH} ${WORDMARK_HEIGHT}`}>
          {WORDMARK_LETTERS.map((d, i) => (
            <Path key={i} d={d} fill={MARK_COLOR} fillRule="evenodd" />
          ))}
        </Svg>
      </Animated.View>
      <Animated.View
        style={{
          position: 'absolute',
          width: markSize,
          height: markSize,
          transform: [{ translateX: move(0, destinationX) }, { scale: move(1, destinationScale) }],
        }}
      >
        <Svg width={markSize} height={markSize} viewBox="0 0 192 192">
          <Path d={MARK_PATH} fill={MARK_COLOR} />
        </Svg>
      </Animated.View>
    </Animated.View>
  );
}
