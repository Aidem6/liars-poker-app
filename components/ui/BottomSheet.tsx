/**
 * A drawer that slides up from the bottom of the screen. Closes on a tap
 * outside, on a swipe down, or with the back gesture. Under reduced motion it
 * only fades.
 *
 * The slide and the drag run on the UI thread (Reanimated), so they stay
 * smooth while JavaScript is busy re-rendering the page underneath.
 */
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Modal, Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import { Gesture, GestureDetector, GestureHandlerRootView } from 'react-native-gesture-handler';
import Animated, {
  Easing,
  interpolate,
  runOnJS,
  useAnimatedScrollHandler,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { elevation, theme } from '@/constants/theme';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { createStyles } from '@/hooks/useThemedStyles';

/** Strong ease-out: moves at once, settles softly. */
const ENTER = Easing.bezier(0.23, 1, 0.32, 1);
/** Leaves at full speed and slows a little as it goes off screen. */
const EXIT = Easing.out(Easing.cubic);
/** Pulled back up without a bounce. */
const SETTLE = { damping: 40, stiffness: 400, mass: 1 };
/** No drag is going on, or the content has not reached its top yet. */
const NONE = -1e9;

export function BottomSheet({
  visible,
  onClose,
  children,
  accessibilityLabel,
}: {
  visible: boolean;
  onClose: () => void;
  children: React.ReactNode;
  accessibilityLabel?: string;
}) {
  const styles = useStyles();
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const reduced = useReducedMotion();
  // Stays mounted until the closing slide has finished.
  const [mounted, setMounted] = useState(visible);
  /** How far the sheet sits below its open place, in points. */
  const offset = useSharedValue(height);
  /** Only used under reduced motion, where the sheet fades instead of sliding. */
  const fade = useSharedValue(0);
  const sheetHeight = useSharedValue(height);
  /** How far the content is scrolled, so a drag down scrolls it back up before it moves the sheet. */
  const scrollY = useSharedValue(0);
  /** Where the finger was when the content reached the top, so the sheet moves from there without a jump. */
  const anchor = useSharedValue(NONE);
  /** True when a swipe already started the closing slide, so closing does not start it again. */
  const swiped = useRef(false);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;

  const unmount = () => setMounted(false);
  const swipedClose = () => {
    swiped.current = true;
    closeRef.current();
  };

  /** Slides the sheet out, at the speed of the flick that closed it when there was one. */
  const slideOut = (velocity: number) => {
    'worklet';
    if (reduced) {
      fade.value = withTiming(0, { duration: 120 }, (done) => done && runOnJS(unmount)());
      return;
    }
    const target = sheetHeight.value + 24;
    const remaining = Math.max(0, target - offset.value);
    // An ease-out cubic starts at three times its average speed; match that to the flick.
    const duration = velocity > 0 ? Math.min(260, Math.max(140, (3 * remaining * 1000) / velocity)) : 240;
    offset.value = withTiming(target, { duration, easing: EXIT }, (done) => done && runOnJS(unmount)());
  };

  useEffect(() => {
    if (visible) {
      swiped.current = false;
      setMounted(true);
      if (reduced) {
        offset.value = 0;
        fade.value = withTiming(1, { duration: 150 });
      } else {
        fade.value = 1;
        offset.value = height;
        offset.value = withTiming(0, { duration: 320, easing: ENTER });
      }
    } else if (mounted && !swiped.current) {
      slideOut(0);
    }
  }, [visible]);

  const onScroll = useAnimatedScrollHandler((e) => {
    scrollY.value = e.contentOffset.y;
  });

  // Swipe down anywhere on the sheet; let go past a quarter of its height (or with a flick) to close.
  // It runs alongside the scrolling, which on iPhone would otherwise keep the finger to itself.
  const scroll = useMemo(() => Gesture.Native(), []);
  const pan = useMemo(
    () =>
      Gesture.Pan()
        .activeOffsetY(10)
        .failOffsetX([-15, 15])
        .simultaneousWithExternalGesture(scroll)
        .onStart(() => {
          anchor.value = NONE;
        })
        .onUpdate((e) => {
          if (anchor.value === NONE) {
            if (scrollY.value > 0) return;
            anchor.value = e.translationY;
          }
          offset.value = Math.max(0, e.translationY - anchor.value);
        })
        .onEnd((e) => {
          const moved = anchor.value === NONE ? 0 : e.translationY - anchor.value;
          anchor.value = NONE;
          if (moved > Math.min(140, sheetHeight.value / 4) || (moved > 20 && e.velocityY > 500)) {
            slideOut(e.velocityY);
            runOnJS(swipedClose)();
          } else {
            offset.value = withSpring(0, SETTLE);
          }
        }),
    [scroll, reduced],
  );

  // The page behind fades with the sheet, and lightens as it is pulled down.
  const backdropStyle = useAnimatedStyle(() => ({
    opacity: fade.value * interpolate(offset.value, [0, sheetHeight.value], [1, 0], 'clamp'),
  }));
  const sheetStyle = useAnimatedStyle(() => ({
    opacity: fade.value,
    transform: [{ translateY: offset.value }],
  }));

  if (!mounted) return null;

  return (
    <Modal visible transparent animationType="none" onRequestClose={onClose} statusBarTranslucent>
      <GestureHandlerRootView style={styles.root}>
        <Animated.View style={[styles.backdrop, backdropStyle]}>
          <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityLabel="Close" accessibilityRole="button" />
        </Animated.View>
        <View style={styles.dock} pointerEvents="box-none">
          <GestureDetector gesture={pan}>
            <Animated.View
              style={[styles.sheet, { maxHeight: height * 0.88, paddingBottom: Math.max(insets.bottom, 16) + 16 }, sheetStyle]}
              accessibilityViewIsModal
              accessibilityLabel={accessibilityLabel}
              onLayout={(e) => (sheetHeight.value = e.nativeEvent.layout.height)}
            >
              <View style={styles.grabArea}>
                <View style={styles.grabber} />
              </View>
              <GestureDetector gesture={scroll}>
                <Animated.ScrollView
                  bounces={false}
                  showsVerticalScrollIndicator={false}
                  contentContainerStyle={styles.content}
                  scrollEventThrottle={16}
                  onScroll={onScroll}
                >
                  {children}
                </Animated.ScrollView>
              </GestureDetector>
            </Animated.View>
          </GestureDetector>
        </View>
      </GestureHandlerRootView>
    </Modal>
  );
}

const useStyles = createStyles((c) => ({
  root: {
    flex: 1,
  },
  backdrop: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: c.overlay,
  },
  dock: {
    flex: 1,
    justifyContent: 'flex-end',
    alignItems: 'center',
  },
  sheet: {
    width: '100%',
    maxWidth: 520,
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    backgroundColor: c.surfaceRaised,
    borderWidth: 1,
    borderBottomWidth: 0,
    borderColor: c.hairline,
    ...(elevation('raised', c.scheme) as object),
  },
  grabArea: {
    alignItems: 'center',
    paddingTop: 12,
    paddingBottom: 20,
  },
  grabber: {
    width: 40,
    height: 5,
    borderRadius: 3,
    backgroundColor: c.hairlineStrong,
  },
  // The sheet keeps its own padding; the page margin setting does not apply inside it.
  content: {
    paddingHorizontal: 24,
    paddingTop: 8,
    paddingBottom: 16,
  },
}));

export default BottomSheet;
