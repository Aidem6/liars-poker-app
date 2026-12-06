/**
 * The pieces of the Settings screen, shared with the Settings sheet in a game:
 * grouped rows (iOS style), the Appearance choice and the Advanced options.
 */
import React from 'react';
import { Platform, Pressable, StyleSheet, Switch, Text, TouchableOpacity, View } from 'react-native';
import { Icon } from 'react-native-elements';
import * as Haptics from 'expo-haptics';
import { elevation, theme } from '@/constants/theme';
import { createStyles, useColors } from '@/hooks/useThemedStyles';
import { useTheme } from '@/app/lib/ThemeContext';
import { DEFAULT_GUTTER, SMALL_GUTTER, type ThemeMode } from '@/utils/themeStorage';
import { setTablePrefs, useTablePrefs, type PickerStyle } from '@/utils/viewModeStorage';

const tap = () => {
  if (Platform.OS !== 'web') Haptics.selectionAsync();
};

/** Where the sections sit: on the page, or on a raised sheet (which needs a different group fill). */
type Surface = 'page' | 'sheet';

export function SectionLabel({ children, first }: { children: string; first?: boolean }) {
  const styles = useStyles();
  return (
    <Text style={[styles.sectionLabel, first && styles.sectionLabelFirst]} accessibilityRole="header">
      {children}
    </Text>
  );
}

export function SectionNote({ children }: { children: string }) {
  const styles = useStyles();
  return <Text style={styles.sectionNote}>{children}</Text>;
}

/** Rows in one rounded box, with hairlines between them. */
export function Group({ children, on = 'page' }: { children: React.ReactNode; on?: Surface }) {
  const styles = useStyles();
  const rows = React.Children.toArray(children).filter(Boolean);
  return (
    <View style={[styles.group, on === 'sheet' && styles.groupOnSheet]}>
      {rows.map((row, index) => (
        <View key={index} style={index > 0 && styles.divided}>
          {row}
        </View>
      ))}
    </View>
  );
}

function RowText({ label, hint, muted }: { label: string; hint?: string; muted?: boolean }) {
  const styles = useStyles();
  return (
    <View style={styles.rowText}>
      <Text style={[styles.rowLabel, muted && styles.rowLabelMuted]}>{label}</Text>
      {hint ? <Text style={styles.rowHint}>{hint}</Text> : null}
    </View>
  );
}

/** A row that opens another page. */
export function LinkRow({ icon, label, onPress }: { icon: string; label: string; onPress: () => void }) {
  const styles = useStyles();
  const c = useColors();
  return (
    <TouchableOpacity
      style={styles.row}
      onPress={() => {
        tap();
        onPress();
      }}
      accessibilityRole="button"
      accessibilityLabel={label}
    >
      <Icon name={icon} size={20} color={c.textMuted} />
      <RowText label={label} />
      <Icon name="chevron-right" size={20} color={c.textFaint} />
    </TouchableOpacity>
  );
}

/** A setting that is on or off. The whole row is the switch, for a bigger target. */
export function SwitchRow({
  label,
  hint,
  value,
  onChange,
  disabled = false,
}: {
  label: string;
  hint?: string;
  value: boolean;
  onChange: (next: boolean) => void;
  disabled?: boolean;
}) {
  const styles = useStyles();
  const c = useColors();
  const flip = () => {
    if (disabled) return;
    tap();
    onChange(!value);
  };
  return (
    <Pressable
      style={styles.row}
      onPress={flip}
      disabled={disabled}
      accessible
      accessibilityRole="switch"
      accessibilityLabel={label}
      accessibilityHint={hint}
      accessibilityState={{ checked: value, disabled }}
    >
      <RowText label={label} hint={hint} muted={disabled} />
      <Switch
        value={value}
        onValueChange={flip}
        disabled={disabled}
        trackColor={{ false: c.surfaceActive, true: c.green }}
        thumbColor="#FFFFFF"
        ios_backgroundColor={c.surfaceActive}
      />
    </Pressable>
  );
}

/** One of a few choices, with a tick on the chosen one. */
function ChoiceRow({ label, hint, selected, onPress }: { label: string; hint: string; selected: boolean; onPress: () => void }) {
  const styles = useStyles();
  const c = useColors();
  return (
    <TouchableOpacity
      style={styles.row}
      onPress={() => {
        if (selected) return;
        tap();
        onPress();
      }}
      accessibilityRole="radio"
      accessibilityLabel={label}
      accessibilityHint={hint}
      accessibilityState={{ selected }}
    >
      <RowText label={label} hint={hint} />
      {/* Keeps its width when hidden, so the text doesn't shift as the tick moves. */}
      <Icon name="check" size={20} color={selected ? c.text : 'transparent'} />
    </TouchableOpacity>
  );
}

const APPEARANCES: Array<{ mode: ThemeMode; label: string }> = [
  { mode: 'system', label: 'Auto' },
  { mode: 'light', label: 'Light' },
  { mode: 'dark', label: 'Dark' },
];

export function AppearanceSection({ first }: { first?: boolean }) {
  const styles = useStyles();
  const { themeMode, setThemeMode } = useTheme();
  return (
    <>
      <SectionLabel first={first}>Appearance</SectionLabel>
      {/* Outer radius = inner radius (9) + padding (3). */}
      <View
        style={styles.segment}
        accessibilityRole="radiogroup"
        accessibilityLabel="Appearance"
      >
        {APPEARANCES.map(({ mode, label }) => {
          const selected = themeMode === mode;
          return (
            <TouchableOpacity
              key={mode}
              style={[styles.segmentItem, selected && styles.segmentItemSelected]}
              onPress={() => {
                if (selected) return;
                tap();
                setThemeMode(mode);
              }}
              accessibilityRole="radio"
              accessibilityState={{ selected }}
            >
              <Text style={[styles.segmentLabel, selected && styles.segmentLabelSelected]}>{label}</Text>
            </TouchableOpacity>
          );
        })}
      </View>
      {themeMode === 'system' && <SectionNote>Follows your device’s light or dark setting.</SectionNote>}
    </>
  );
}

const PICKERS: Array<{ value: PickerStyle; label: string; hint: string }> = [
  { value: 'classic', label: 'Classic', hint: 'Hand types in a row, bets below' },
  { value: 'list', label: 'Hand list', hint: 'Under the buttons; opens a list of hands' },
  { value: 'card', label: 'Swipe card', hint: 'Swipe up or down for the next bet, sideways for the next hand' },
];

/** Options most players never need: how dark mode looks, margins, and other ways to show the game. */
export function AdvancedSection({ on = 'page' }: { on?: Surface }) {
  const { darkStyle, setDarkStyle, gutter, setGutter } = useTheme();
  const prefs = useTablePrefs();
  const experimentalAvailable = !prefs.timeline;
  return (
    <>
      <SectionLabel>Advanced</SectionLabel>
      <Group on={on}>
        <SwitchRow
          label="Dark gray"
          hint="Dark mode in dark gray instead of black"
          value={darkStyle === 'default'}
          onChange={(on) => setDarkStyle(on ? 'default' : 'black')}
        />
        <SwitchRow
          label="Small margins"
          hint="Less space at the edges of the screen"
          value={gutter === SMALL_GUTTER}
          onChange={(on) => setGutter(on ? SMALL_GUTTER : DEFAULT_GUTTER)}
        />
        <SwitchRow
          label="Timeline view"
          hint="Shows the game as a list of moves instead of a table"
          value={prefs.timeline}
          onChange={(timeline) => setTablePrefs({ timeline })}
        />
        <SwitchRow
          label="Experimental table"
          hint={experimentalAvailable ? 'Each player’s bet as cards, and new ways to pick a bet' : 'Turn off Timeline view to use it'}
          value={prefs.experimental && experimentalAvailable}
          onChange={(experimental) => setTablePrefs({ experimental })}
          disabled={!experimentalAvailable}
        />
      </Group>

      {prefs.experimental && experimentalAvailable && (
        <>
          <SectionLabel>Bet picker</SectionLabel>
          <View accessibilityRole="radiogroup" accessibilityLabel="Bet picker">
            <Group on={on}>
              {PICKERS.map((option) => (
                <ChoiceRow
                  key={option.value}
                  label={option.label}
                  hint={option.hint}
                  selected={prefs.picker === option.value}
                  onPress={() => setTablePrefs({ picker: option.value })}
                />
              ))}
            </Group>
          </View>
        </>
      )}
    </>
  );
}

const useStyles = createStyles((c) => ({
  sectionLabel: {
    marginTop: 28,
    marginBottom: 8,
    paddingHorizontal: 4,
    fontSize: theme.font.small,
    fontWeight: '600',
    color: c.textMuted,
    textTransform: 'uppercase',
    letterSpacing: 0.6,
  },
  sectionLabelFirst: {
    marginTop: 8,
  },
  sectionNote: {
    marginTop: 8,
    paddingHorizontal: 4,
    fontSize: theme.font.small,
    lineHeight: 17,
    color: c.textMuted,
  },
  group: {
    borderRadius: theme.radius.lg,
    backgroundColor: c.surface,
    borderWidth: c.scheme === 'light' ? 0 : StyleSheet.hairlineWidth,
    borderColor: c.hairline,
    paddingHorizontal: 16,
    overflow: 'hidden',
  },
  // A sheet is already raised (surfaceRaised); its groups take the control fill to stand apart.
  groupOnSheet: {
    backgroundColor: c.scheme === 'light' ? c.bg : c.control,
    borderWidth: 0,
  },
  divided: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: c.hairlineStrong,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minHeight: 52,
    paddingVertical: 10,
  },
  rowText: {
    flex: 1,
    minWidth: 0,
  },
  rowLabel: {
    fontSize: theme.font.label,
    color: c.text,
  },
  rowLabelMuted: {
    color: c.textMuted,
  },
  rowHint: {
    marginTop: 2,
    fontSize: theme.font.small,
    lineHeight: 16,
    color: c.textMuted,
  },
  segment: {
    flexDirection: 'row',
    gap: 2,
    padding: 3,
    borderRadius: theme.radius.md,
    // Light: a grey track with a white pill. Dark: a dark track with a lighter pill.
    backgroundColor: c.scheme === 'light' ? c.control : c.surface,
  },
  segmentItem: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 38,
    borderRadius: theme.radius.sm,
  },
  segmentItemSelected: {
    backgroundColor: c.scheme === 'light' ? c.surface : c.surfaceActive,
    ...(c.scheme === 'light' ? (elevation('card', 'light') as object) : null),
  },
  segmentLabel: {
    fontSize: theme.font.body,
    color: c.textMuted,
  },
  segmentLabelSelected: {
    color: c.text,
    fontWeight: '600',
  },
}));
