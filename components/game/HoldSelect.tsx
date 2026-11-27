import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Animated, Easing, GestureResponderEvent, LayoutChangeEvent, PanResponder, Platform, Pressable, StyleSheet, View } from 'react-native';
import * as Haptics from 'expo-haptics';
import { BlurView } from 'expo-blur';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Icon } from 'react-native-elements';
import { elevation, theme } from '@/constants/theme';
import { createStyles, useColors } from '@/hooks/useThemedStyles';

export interface SelectItem {
  key: string;
  /** What a screen reader says for this option. */
  label: string;
  /** The option in the open list; a function gets the row height the list could fit. */
  node: React.ReactNode | ((rowHeight: number) => React.ReactNode);
  /** What the closed button shows when this is the choice; `node` when left out. */
  button?: React.ReactNode;
}

interface HoldSelectProps {
  /** Lowest first: the list opens upwards, so the first item sits nearest the thumb. */
  items: SelectItem[];
  index: number;
  onSelect: (index: number) => void;
  disabled?: boolean;
  /** Unused: the list always opens just above the button. Accepted so it can stand in for a wheel. */
  float?: boolean;
  /** Unused: a dropdown is always one row at rest. Accepted so it can stand in for a wheel. */
  compact?: boolean;
  style?: object;
  /** Taller buttons and rows, for richer options. */
  buttonHeight?: number;
  rowHeight?: number;
  /** Where the open list sits, relative to this button: e.g. spanning the whole picker. Default: the button's width. */
  listFrame?: { left: number; width: number };
  /** Dims the screen behind the open list. */
  scrim?: boolean;
  /** 'start' lines the button's content up with the options' left edge, the arrow at the far end. */
  align?: 'center' | 'start';
  onLayout?: (event: LayoutChangeEvent) => void;
}

const BUTTON_H = 48;
const ROW_H = 44;
/** Space between the button and the list above it. */
const GAP = 8;
/** Padding inside the list. */
const PAD = 4;
/** Movement before a press counts as a slide rather than a tap. */
const SLOP = 6;
/** Rows never shrink below this to fit the screen. */
const MIN_ROW_H = 44;
/** Room kept free above the open list, below the status bar. */
const TOP_ROOM = 8;

/**
 * The blur is faded by its strength, not its opacity: a see-through blur (or one
 * inside a fading view) stops blurring on iOS and in browsers, then pops in at the end.
 */
const AnimatedBlurView = Animated.createAnimatedComponent(BlurView);

/**
 * Haptics are a nicety and must never break a move. Phones get the system ones;
 * on the web only Android browsers can buzz (iPhone Safari has no vibration at all).
 */
const buzz = (native: () => Promise<void>, webMs: number) => {
  try {
    if (Platform.OS === 'web') {
      if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') navigator.vibrate(webMs);
      return;
    }
    Promise.resolve(native()).catch(() => {});
  } catch {
    // ignore
  }
};
const openTick = () => buzz(() => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Soft), 6);
const hoverTick = () => buzz(() => Haptics.selectionAsync(), 4);
const pickTick = () => buzz(() => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light), 10);

/**
 * A button showing the current choice. Press it and the options open above it,
 * lowest at the bottom; slide up to one and let go to pick it. A quick tap
 * leaves the list open to tap an option instead; tapping anywhere else closes it.
 */
export default function HoldSelect({
  items,
  index,
  onSelect,
  disabled = false,
  style,
  buttonHeight = BUTTON_H,
  rowHeight = ROW_H,
  listFrame,
  scrim = false,
  align = 'center',
  onLayout,
}: HoldSelectProps) {
  const styles = useStyles();
  const c = useColors();
  /** 'hold': open while the finger is down; 'tap': left open after a tap. */
  const [mode, setMode] = useState<null | 'hold' | 'tap'>(null);
  /** The option under the finger while sliding. */
  const [hovered, setHovered] = useState<number | null>(null);
  const appear = useRef(new Animated.Value(0)).current;
  const insets = useSafeAreaInsets();
  /** Row height for this opening: as asked, or less when the list would run off the top of the screen. */
  const [fitRow, setFitRow] = useState(rowHeight);

  const live = useRef({ items, onSelect, disabled, mode, rowHeight, top: insets.top });
  live.current = { items, onSelect, disabled, mode, rowHeight, top: insets.top };
  const gesture = useRef({ listBottom: 0, moved: false, hovered: null as number | null, wasOpen: false, rowH: rowHeight });

  // Before paint, so the list never shows a frame of the last opening's finished state.
  useLayoutEffect(() => {
    if (!mode) return;
    appear.setValue(0);
    Animated.timing(appear, { toValue: 1, duration: 160, easing: Easing.out(Easing.cubic), useNativeDriver: false }).start();
  }, [mode !== null]);

  // The turn passed while the list was open.
  useEffect(() => {
    if (disabled) close();
  }, [disabled]);

  const close = () => {
    appear.stopAnimation();
    appear.setValue(0);
    gesture.current.hovered = null;
    setHovered(null);
    setMode(null);
  };

  const pick = (row: number) => {
    pickTick();
    close();
    live.current.onSelect(row);
  };

  /** The option under a finger at `pageY`, counted up from the bottom of the list; null off the list. */
  const rowAt = (pageY: number) => {
    const fromBottom = gesture.current.listBottom - PAD - pageY;
    if (fromBottom < 0) return null;
    const row = Math.floor(fromBottom / gesture.current.rowH);
    return row < live.current.items.length ? row : null;
  };

  const responder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => !live.current.disabled && live.current.items.length > 0,
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: (event: GestureResponderEvent) => {
        const g = gesture.current;
        const { pageY, locationY } = event.nativeEvent;
        // The button's content ignores touches, so locationY is measured from the button's top.
        g.listBottom = pageY - locationY - GAP;
        g.moved = false;
        g.hovered = null;
        g.wasOpen = live.current.mode === 'tap';
        if (!g.wasOpen) {
          const { items: options, rowHeight: wantedRow, top } = live.current;
          const room = g.listBottom - top - TOP_ROOM - 2 * PAD;
          g.rowH = Math.max(MIN_ROW_H, Math.min(wantedRow, Math.floor(room / Math.max(1, options.length))));
          setFitRow(g.rowH);
          setMode('hold');
          openTick();
        }
      },
      onPanResponderMove: (event, state) => {
        const g = gesture.current;
        if (!g.moved && Math.abs(state.dy) < SLOP && Math.abs(state.dx) < SLOP) return;
        if (!g.moved) {
          g.moved = true;
          setMode('hold');
        }
        const row = rowAt(event.nativeEvent.pageY);
        if (row !== g.hovered) {
          g.hovered = row;
          setHovered(row);
          if (row !== null) hoverTick();
        }
      },
      onPanResponderRelease: () => {
        const g = gesture.current;
        if (g.moved) {
          // Let go over an option to pick it; anywhere else lets the choice stand.
          if (g.hovered !== null) pick(g.hovered);
          else close();
        } else if (g.wasOpen) {
          close(); // a second tap on the button closes it
        } else {
          setMode('tap');
        }
      },
      onPanResponderTerminate: () => close(),
    }),
  ).current;

  const current = items[Math.max(0, Math.min(items.length - 1, index))];
  const open = mode !== null;

  return (
    <View style={[styles.slot, { height: buttonHeight }, open && styles.slotOpen, style]} onLayout={onLayout}>
      {open && scrim && (
        <Animated.View pointerEvents="none" style={[styles.backdrop, styles.scrim, { opacity: appear }]} />
      )}
      {mode === 'tap' && (
        // Catches a tap anywhere else on the screen, to close the list.
        <Pressable style={styles.backdrop} onPress={close} accessibilityLabel="Close" />
      )}

      {open && (
        <Animated.View
          style={[
            styles.list,
            { bottom: buttonHeight + GAP },
            listFrame && { left: listFrame.left, right: undefined, width: listFrame.width },
            // Only the slide here: fading this view would also fade (and break) the blur inside it.
            { transform: [{ translateY: appear.interpolate({ inputRange: [0, 1], outputRange: [8, 0] }) }] },
          ]}
        >
          <AnimatedBlurView
            intensity={appear.interpolate({ inputRange: [0, 1], outputRange: [0, 60] })}
            tint={c.scheme === 'light' ? 'light' : 'dark'}
            style={[StyleSheet.absoluteFill, styles.clip]}
          />
          <Animated.View style={[StyleSheet.absoluteFill, styles.clip, styles.frost, { opacity: appear }]} />
          <Animated.View style={[styles.options, { opacity: appear }]}>
          {items.map((item, row) => (
            <Pressable
              key={item.key}
              disabled={mode !== 'tap'}
              onPress={() => pick(row)}
              accessibilityRole="button"
              accessibilityLabel={item.label}
              accessibilityState={{ selected: row === index }}
              style={[styles.option, { height: fitRow }, row === index && styles.optionCurrent, row === hovered && styles.optionHovered]}
            >
              {typeof item.node === 'function' ? item.node(fitRow) : item.node}
            </Pressable>
          ))}
          </Animated.View>
        </Animated.View>
      )}

      <View
        style={[styles.button, { height: buttonHeight }, open && styles.buttonOpen]}
        {...responder.panHandlers}
        accessible
        accessibilityRole="button"
        accessibilityLabel={current?.label}
        accessibilityHint="Opens the options"
        accessibilityState={{ disabled, expanded: open }}
      >
        <View style={[styles.buttonContent, align === 'start' && styles.buttonContentStart]} pointerEvents="none">
          {current?.button ?? (typeof current?.node === 'function' ? current.node(buttonHeight) : current?.node)}
          <Icon name={open ? 'expand-more' : 'expand-less'} size={16} color={c.textFaint} />
        </View>
      </View>
    </View>
  );
}

const useStyles = createStyles((c) => ({
  slot: {
    height: BUTTON_H,
    ...(Platform.OS === 'web' ? { userSelect: 'none', touchAction: 'none' } : null),
  },
  slotOpen: {
    zIndex: 10,
    elevation: 10,
  },
  backdrop: {
    position: 'absolute',
    top: -3000,
    bottom: -3000,
    left: -3000,
    right: -3000,
  },
  scrim: {
    backgroundColor: c.scheme === 'light' ? 'rgba(0,0,0,0.18)' : 'rgba(0,0,0,0.45)',
  },
  button: {
    height: BUTTON_H,
    borderRadius: theme.radius.lg, // Same as the Check and Bet buttons.
    backgroundColor: c.scheme === 'light' ? 'rgba(0,0,0,0.04)' : 'rgba(255,255,255,0.06)',
    justifyContent: 'center',
    ...(Platform.OS === 'web' ? ({ cursor: 'pointer' } as object) : null),
  },
  // Content starts where the options' content does: list padding plus option padding.
  buttonContentStart: {
    justifyContent: 'space-between',
    paddingLeft: PAD + 10,
    paddingRight: 10,
  },
  buttonOpen: {
    backgroundColor: c.scheme === 'light' ? 'rgba(0,0,0,0.08)' : 'rgba(255,255,255,0.11)',
  },
  buttonContent: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3,
    paddingHorizontal: 8,
  },
  // Opens upwards from the button; column-reverse puts the lowest option at the bottom.
  list: {
    position: 'absolute',
    left: 0,
    right: 0,
    padding: PAD,
    borderRadius: theme.radius.lg,
    ...(elevation('raised', c.scheme) as object),
  },
  // column-reverse puts the lowest option at the bottom.
  options: {
    flexDirection: 'column-reverse',
  },
  clip: {
    borderRadius: theme.radius.lg,
    overflow: 'hidden',
  },
  frost: {
    backgroundColor: c.scheme === 'light' ? 'rgba(255,255,255,0.6)' : 'rgba(28,28,31,0.55)',
  },
  // Outer radius = list radius (14) - padding (4).
  option: {
    height: ROW_H,
    borderRadius: theme.radius.lg - PAD,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3,
  },
  optionCurrent: {
    backgroundColor: c.scheme === 'light' ? 'rgba(0,0,0,0.05)' : 'rgba(255,255,255,0.07)',
  },
  optionHovered: {
    backgroundColor: c.scheme === 'light' ? 'rgba(0,0,0,0.12)' : 'rgba(255,255,255,0.16)',
  },
}));
