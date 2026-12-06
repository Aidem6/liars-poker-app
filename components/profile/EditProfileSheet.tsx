/**
 * Change the name and the picture. Everything is saved on this device.
 * Opened from the profile and from the name on the home screen.
 */
import React, { useEffect, useRef, useState } from 'react';
import {
  Animated,
  Easing,
  KeyboardAvoidingView,
  LayoutChangeEvent,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  Text,
  View,
} from 'react-native';
import * as Haptics from 'expo-haptics';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Button, PressableScale } from '@/components/ui/Button';
import { TextField } from '@/components/ui/TextField';
import { Appear } from '@/components/ui/motion';
import { elevation, theme } from '@/constants/theme';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { createStyles, useColors } from '@/hooks/useThemedStyles';
import { AVATAR_CATEGORIES, categoryOf } from '@/utils/avatars';
import { Profile } from '@/utils/profileStore';
import { nameProblem } from '@/utils/nameFilter';
import { Avatar } from './Avatar';
import { Emoji } from '@/components/ui/Emoji';

const COLUMNS = 4;
/** The grid keeps the height of the longest tab, so the sheet does not jump when switching. */
const MAX_ROWS = Math.max(...AVATAR_CATEGORIES.map((c) => Math.ceil(c.items.length / COLUMNS)));
const native = Platform.OS !== 'web';

interface EditProfileSheetProps {
  visible: boolean;
  name: string;
  /** Signed-in players keep their account name. */
  canRename: boolean;
  avatar: Profile['avatar'];
  onSave: (name: string, avatar: Profile['avatar']) => void;
  onClose: () => void;
  /** Shown at the top; defaults to "Edit profile". */
  title?: string;
}

/** A springy pop, played each time `key` changes (not on the first render). */
function usePop(key: string) {
  const reduced = useReducedMotion();
  const scale = useRef(new Animated.Value(1)).current;
  const tilt = useRef(new Animated.Value(0)).current;
  const first = useRef(true);

  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    if (reduced) return;
    scale.setValue(0.72);
    tilt.setValue(-1);
    const animation = Animated.parallel([
      Animated.spring(scale, { toValue: 1, friction: 4, tension: 180, useNativeDriver: native }),
      Animated.spring(tilt, { toValue: 0, friction: 3, tension: 120, useNativeDriver: native }),
    ]);
    animation.start();
    return () => animation.stop();
  }, [key]);

  return {
    transform: [
      { scale },
      { rotate: tilt.interpolate({ inputRange: [-1, 1], outputRange: ['-8deg', '8deg'] }) },
    ],
  };
}

export function EditProfileSheet({ visible, name, canRename, avatar, onSave, onClose, title }: EditProfileSheetProps) {
  const styles = useStyles();
  const c = useColors();
  const insets = useSafeAreaInsets();
  const reduced = useReducedMotion();
  const [draftName, setDraftName] = useState(name);
  const [emoji, setEmoji] = useState(avatar.emoji);
  const [tab, setTab] = useState(() => categoryOf(avatar.emoji));
  const [gridWidth, setGridWidth] = useState(0);
  const pop = usePop(emoji);

  useEffect(() => {
    if (!visible) return;
    setDraftName(name);
    setEmoji(avatar.emoji);
    setTab(categoryOf(avatar.emoji));
  }, [visible]);

  const trimmed = draftName.trim();
  const nameError = canRename ? nameProblem(draftName) : null;
  const save = () => {
    if (canRename && (!trimmed || nameError)) return;
    onSave(canRename ? trimmed : name, { emoji });
  };

  const pick = (glyph: string) => {
    if (glyph === emoji) return;
    if (native) Haptics.selectionAsync();
    setEmoji(glyph);
  };

  const category = AVATAR_CATEGORIES.find((cat) => cat.id === tab) ?? AVATAR_CATEGORIES[0];
  const cell = gridWidth / COLUMNS;
  const onGridLayout = (e: LayoutChangeEvent) => setGridWidth(Math.floor(e.nativeEvent.layout.width));

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose} statusBarTranslucent>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.backdrop}>
        <Pressable style={StyleSheetFill} onPress={onClose} accessible={false} />
        {/* Keeps the sheet clear of the notch and the home bar, also when the keyboard pushes it up. */}
        <View
          style={[styles.overlay, { paddingTop: insets.top + 12, paddingBottom: Math.max(insets.bottom, 12) }]}
          pointerEvents="box-none"
        >
          <View style={styles.sheet}>
            <ScrollView bounces={false} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
              <Text style={styles.title} accessibilityRole="header">{title ?? 'Edit profile'}</Text>

              <View style={styles.preview}>
                <Animated.View style={pop}>
                  <Avatar emoji={emoji} size={112} />
                </Animated.View>
              </View>

              {canRename && (
                <>
                  <TextField
                    value={draftName}
                    onChangeText={setDraftName}
                    placeholder="Ada"
                    maxLength={20}
                    autoCorrect={false}
                    returnKeyType="done"
                    onSubmitEditing={save}
                    accessibilityLabel="Name"
                    style={styles.nameField}
                  />
                  <Text style={[styles.hint, nameError && { color: c.red }]} accessibilityLiveRegion="polite">
                    {nameError ?? 'Other players see this name at the table.'}
                  </Text>
                </>
              )}

              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                style={styles.tabsScroll}
                contentContainerStyle={styles.tabs}
                accessibilityRole="tablist"
              >
                {AVATAR_CATEGORIES.map((cat) => {
                  const selected = cat.id === tab;
                  return (
                    <PressableScale
                      key={cat.id}
                      onPress={() => setTab(cat.id)}
                      style={[styles.tab, selected && styles.tabSelected]}
                      hoverStyle={!selected && styles.tabHover}
                      accessibilityRole="tab"
                      accessibilityState={{ selected }}
                    >
                      <Text style={[styles.tabText, selected && styles.tabTextSelected]}>{cat.title}</Text>
                    </PressableScale>
                  );
                })}
              </ScrollView>

              <View
                style={[styles.gridArea, cell > 0 && { minHeight: MAX_ROWS * cell }]}
                onLayout={onGridLayout}
              >
                {cell > 0 && (
                  <Appear key={tab} animate={!reduced} from={{ translateY: 6 }} duration={200}>
                    <View style={styles.grid} accessibilityRole="radiogroup" accessibilityLabel={`${category.title} pictures`}>
                      {category.items.map((item) => {
                        const selected = item.glyph === emoji;
                        return (
                          <View key={item.glyph} style={[styles.cell, { width: cell, height: cell }]}>
                            <PressableScale
                              onPress={() => pick(item.glyph)}
                              style={[styles.cellInner, selected && { borderColor: c.text }]}
                              hoverStyle={!selected && styles.cellHover}
                              accessibilityRole="radio"
                              accessibilityState={{ selected }}
                              accessibilityLabel={item.name}
                            >
                              <Emoji glyph={item.glyph} size={Math.round(cell * 0.72)} />
                            </PressableScale>
                          </View>
                        );
                      })}
                    </View>
                  </Appear>
                )}
              </View>

            </ScrollView>
            {/* Outside the scroll, so Save is always in reach. */}
            <View style={styles.buttons}>
              <Button label="Cancel" variant="secondary" onPress={onClose} style={styles.button} />
              <Button label="Save" onPress={save} disabled={canRename && (!trimmed || !!nameError)} style={styles.button} />
            </View>
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const StyleSheetFill = { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 } as const;

const useStyles = createStyles((c, l) => ({
  backdrop: {
    flex: 1,
    backgroundColor: c.overlay,
  },
  overlay: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: l.e(16),
  },
  sheet: {
    width: '100%',
    maxWidth: 420,
    // Shrinks to the room left between the safe areas (and the keyboard); the grid scrolls inside.
    flexShrink: 1,
    borderRadius: theme.radius.xl,
    padding: 20,
    backgroundColor: c.surfaceRaised,
    borderWidth: 1,
    borderColor: c.hairline,
    ...(elevation('raised', c.scheme) as object),
  },
  title: {
    fontSize: theme.font.label,
    fontWeight: '600',
    color: c.text,
    textAlign: 'center',
  },
  preview: {
    alignItems: 'center',
    marginTop: 12,
    marginBottom: 16,
  },
  nameField: {
    textAlign: 'center',
  },
  hint: {
    marginTop: 6,
    fontSize: theme.font.small,
    color: c.textMuted,
    textAlign: 'center',
  },
  tabsScroll: {
    marginTop: 18,
    marginHorizontal: -20,
    flexGrow: 0,
  },
  tabs: {
    paddingHorizontal: 20,
    gap: 4,
  },
  tab: {
    paddingHorizontal: 16,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tabSelected: {
    backgroundColor: c.surfaceActive,
  },
  tabHover: {
    backgroundColor: c.controlHover,
  },
  tabText: {
    fontSize: theme.font.label,
    fontWeight: '500',
    color: c.textMuted,
  },
  tabTextSelected: {
    color: c.text,
    fontWeight: '600',
  },
  gridArea: {
    marginTop: 12,
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  cell: {
    padding: 3,
  },
  cellInner: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 20,
    borderWidth: 2,
    borderColor: 'transparent',
  },
  cellHover: {
    backgroundColor: c.controlHover,
  },
  buttons: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 18,
  },
  button: {
    flex: 1,
  },
}));

export default EditProfileSheet;
