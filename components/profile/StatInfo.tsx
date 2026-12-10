/**
 * The drawer that explains one statistic: its icon and name, where the
 * player's value sits on a labelled scale (for percentages), and a few
 * plain sentences on what it counts. At the bottom, a button to share the
 * player's number as text, with a link to the game.
 */
import React, { useEffect, useRef, useState } from 'react';
import { Platform, Share, Text, View } from 'react-native';
import { Icon } from 'react-native-elements';
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import * as Clipboard from 'expo-clipboard';
import { Button } from '@/components/ui/Button';
import { BottomSheet } from '@/components/ui/BottomSheet';
import { SwapIcon } from '@/components/ui/motion';
import { tabularNums, theme } from '@/constants/theme';
import { createStyles, useColors } from '@/hooks/useThemedStyles';
import { WEB_ORIGIN } from '@/utils/roomCode';
import { StyleId, STYLES } from '@/utils/stats';
import { mix } from './charts';

export interface Band {
  label: string;
  /** Upper end of the band, in percent. The last band runs to 100. */
  upTo: number;
}

export interface StatInfo {
  icon: string;
  title: string;
  body: string;
  /** Labelled ranges for a percentage, shown with the player's value marked. */
  bands?: Band[];
  /** The player's value, 0..1, for the scale. */
  value?: number | null;
  /** Colours for the scale, low to high. */
  colors?: [string, string];
  /** Marks this play style in the list of all four. */
  style?: StyleId | null;
  /**
   * One sentence with the player's own numbers, for sharing. Without it the
   * drawer has no share button (there is nothing of the player's to share yet).
   */
  summary?: string;
}

/**
 * What the share button sends: the game's name, the player's sentence, then the
 * link on its own line so chat apps show a preview of the game.
 */
export function shareText(summary: string): string {
  return `Liar's Poker\n\n${summary}\n\nPlay with me: ${WEB_ORIGIN}`;
}

/** What each statistic means. The screens add the player's value. */
export const INFO = {
  winRate: {
    icon: 'trophy-outline',
    title: 'Win rate',
    body: 'How many of your games you won. Only games you played to the end count. With four players at the table, winning one game in four is a fair share.',
    bands: [
      { label: 'Rough', upTo: 15 },
      { label: 'Learning', upTo: 25 },
      { label: 'Fair', upTo: 35 },
      { label: 'Strong', upTo: 50 },
      { label: 'Shark', upTo: 100 },
    ],
  },
  timePlayed: {
    icon: 'clock-outline',
    title: 'Time played',
    body: 'Time spent in games you played, from the first deal until you won or went out. Watching other games does not count.',
  },
  liarsCaught: {
    icon: 'eye-outline',
    title: 'Liars caught',
    body: 'When you check a bet, everyone shows their cards. This is how often the bet turned out to be a lie, which means your check was right.',
    bands: [
      { label: 'Jumpy', upTo: 20 },
      { label: 'Hasty', upTo: 40 },
      { label: 'Even', upTo: 60 },
      { label: 'Sharp', upTo: 80 },
      { label: 'Psychic', upTo: 100 },
    ],
  },
  betsHeld: {
    icon: 'shield-check-outline',
    title: 'Bets held',
    body: 'When someone checks your bet, this is how often the cards were really there. A low number means you bluff a lot, and people notice.',
    bands: [
      { label: 'Wild', upTo: 20 },
      { label: 'Risky', upTo: 40 },
      { label: 'Mixed', upTo: 60 },
      { label: 'Solid', upTo: 80 },
      { label: 'Honest', upTo: 100 },
    ],
  },
  checkRate: {
    icon: 'target',
    title: 'Check rate',
    body: 'Out of all your moves, how many were checks instead of raising the bet. Checking a lot ends deals early; raising keeps the pressure on.',
    bands: [
      { label: 'Never', upTo: 10 },
      { label: 'Patient', upTo: 20 },
      { label: 'Balanced', upTo: 30 },
      { label: 'Doubtful', upTo: 40 },
      { label: 'Always', upTo: 100 },
    ],
  },
  games: {
    icon: 'cards-playing-outline',
    title: 'Games',
    body: 'Games you played to the end. Average place is where you usually finish: 1.0 would mean you won every game. Last games shows your newest result first.',
  },
  deals: {
    icon: 'hand-back-left-outline',
    title: 'Deals',
    body: 'Every deal ends with a check, and someone takes a card. Kept cards is how often that was not you. Knockouts counts players who went out after losing a check against you.',
  },
  checks: {
    icon: 'target',
    title: 'Checks',
    body: 'Check rate is how many of your moves were checks. Liars caught is how often your check found a lie. Bets held is how often your own bet was there when someone checked it.',
  },
  winStreak: {
    icon: 'fire',
    title: 'Win streak',
    body: 'Games won in a row, up to your latest game. Best is your longest run so far.',
  },
  caughtBluffing: {
    icon: 'drama-masks',
    title: 'Caught bluffing',
    body: 'Times someone checked your bet and the cards were not there, so you took a card.',
  },
  timedOut: {
    icon: 'timer-sand',
    title: 'Timed out',
    body: 'Turns where your time ran out and the game moved for you. Those moves are left out of your other numbers.',
  },
  bets: {
    icon: 'poker-chip',
    title: 'Bets',
    body: 'Bets made counts every bet you chose yourself. Boldest bet held is your highest bet that nobody caught. Favourite bet is the one you make most often.',
  },
  playStyle: {
    icon: 'compass-outline',
    title: 'Play style',
    body: 'Up the map means you check more, down means you raise more. Left means your bets hold up when checked, right means they often get caught. Your style is the corner you lean toward.',
  },
} satisfies Record<string, StatInfo>;

export function StatInfoSheet({ info, visible, onClose }: { info: StatInfo; visible: boolean; onClose: () => void }) {
  const styles = useStyles();
  const c = useColors();
  const scale = info.bands ? <Scale bands={info.bands} value={info.value ?? null} colors={info.colors ?? [c.textFaint, c.text]} /> : null;
  const styleList = info.style !== undefined ? <StyleList active={info.style} /> : null;
  return (
    <BottomSheet visible={visible} onClose={onClose} accessibilityLabel={info.title}>
      <View>
        <View style={styles.badge}>
          <Icon name={info.icon} type="material-community" size={30} color={c.onPrimary} />
        </View>
        <Text style={styles.title} accessibilityRole="header">{info.title}</Text>
        {scale}
        {styleList}
        <Text style={styles.body}>{info.body}</Text>
        {info.summary ? <ShareActions summary={info.summary} /> : null}
      </View>
    </BottomSheet>
  );
}

const canShareText =
  Platform.OS !== 'web' || (typeof navigator !== 'undefined' && typeof (navigator as any).share === 'function');


/** Shares the player's sentence with a link; with no share sheet (some browsers), copies it. */
function ShareActions({ summary }: { summary: string }) {
  const styles = useStyles();
  const c = useColors();
  const [copied, setCopied] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current);
  }, []);

  const share = async () => {
    const text = shareText(summary);
    try {
      if (!canShareText) {
        await Clipboard.setStringAsync(text);
        setCopied(true);
        if (timer.current) clearTimeout(timer.current);
        timer.current = setTimeout(() => setCopied(false), 2000);
      } else if (Platform.OS === 'web') {
        await (navigator as any).share({ text });
      } else {
        await Share.share({ message: text });
      }
    } catch {
      // Dismissed, or the clipboard is blocked.
    }
  };

  return (
    <View style={styles.actions}>
      <Button
        label={copied ? 'Copied' : 'Share'}
        size="md"
        variant="secondary"
        onPress={share}
        icon={
          <SwapIcon
            show={copied ? 'second' : 'first'}
            size={16}
            first={<MaterialIcons name="ios-share" size={16} color={c.text} />}
            second={<MaterialIcons name="check" size={16} color={c.green} />}
          />
        }
      />
    </View>
  );
}

/** Five labelled ranges in a row, with the player's range lit up. */
function Scale({ bands, value, colors }: { bands: Band[]; value: number | null; colors: [string, string] }) {
  const styles = useStyles();
  const percent = value == null ? null : Math.round(value * 100);
  const active = percent == null ? -1 : bands.findIndex((b, i) => percent < b.upTo || i === bands.length - 1);
  const ranges = bands.map((b, i) => {
    const from = i === 0 ? 0 : bands[i - 1].upTo;
    return i === bands.length - 1 ? `${from}+` : `${from}–${b.upTo}`;
  });
  return (
    <View
      style={styles.scale}
      accessible
      accessibilityLabel={percent == null ? 'No value yet' : `You: ${percent}%, ${bands[active].label}`}
    >
      {percent != null && (
        <Text style={styles.scaleValue}>
          {percent}
          <Text style={styles.scaleUnit}>%</Text>
        </Text>
      )}
      <View style={styles.scaleRow}>
        {bands.map((b, i) => (
          <Text key={b.label} style={[styles.scaleLabel, i === active && styles.scaleOn]} numberOfLines={1}>
            {b.label}
          </Text>
        ))}
      </View>
      <View style={styles.scaleRow}>
        {bands.map((b, i) => (
          <View
            key={b.label}
            style={[styles.scaleBar, i === active && { backgroundColor: mix(colors[0], colors[1], i / (bands.length - 1)) }]}
          />
        ))}
      </View>
      <View style={styles.scaleRow}>
        {ranges.map((r, i) => (
          <Text key={r} style={[styles.scaleRange, i === active && styles.scaleOn]} numberOfLines={1}>
            {r}
          </Text>
        ))}
      </View>
    </View>
  );
}

/** All four play styles, the player's one marked. */
function StyleList({ active }: { active: StyleId | null }) {
  const styles = useStyles();
  const c = useColors();
  return (
    <View style={styles.styles}>
      {(Object.keys(STYLES) as StyleId[]).map((id) => {
        const on = id === active;
        return (
          <View key={id} style={[styles.styleRow, on && styles.styleRowOn]}>
            <View style={styles.styleText}>
              <Text style={[styles.styleTitle, on && { color: c.text }]}>{STYLES[id].title}</Text>
              <Text style={styles.styleBlurb}>{STYLES[id].blurb}</Text>
            </View>
            {on ? <Text style={styles.you}>You</Text> : null}
          </View>
        );
      })}
    </View>
  );
}

const useStyles = createStyles((c) => ({
  actions: {
    marginTop: 16,
    gap: 8,
  },
  badge: {
    alignSelf: 'center',
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: c.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {
    marginTop: 14,
    fontSize: 24,
    fontWeight: '600',
    color: c.text,
    textAlign: 'center',
  },
  body: {
    marginTop: 20,
    marginBottom: 8,
    fontSize: 16,
    lineHeight: 23,
    color: c.textSoft,
    textAlign: 'center',
  },
  scale: {
    marginTop: 20,
    gap: 8,
  },
  scaleValue: {
    alignSelf: 'center',
    marginBottom: 8,
    fontSize: 44,
    lineHeight: 50,
    fontWeight: '600',
    letterSpacing: -0.5,
    color: c.text,
    ...tabularNums,
  },
  scaleUnit: {
    fontSize: 22,
    letterSpacing: 0,
    color: c.textSoft,
  },
  scaleRow: {
    flexDirection: 'row',
    gap: 4,
  },
  scaleLabel: {
    flex: 1,
    fontSize: 13,
    color: c.textMuted,
    textAlign: 'center',
  },
  scaleBar: {
    flex: 1,
    height: 8,
    borderRadius: 4,
    backgroundColor: c.track,
  },
  scaleRange: {
    flex: 1,
    fontSize: 13,
    color: c.textMuted,
    textAlign: 'center',
    ...tabularNums,
  },
  scaleOn: {
    color: c.text,
    fontWeight: '600',
  },
  styles: {
    marginTop: 20,
    gap: 8,
  },
  styleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 12,
    borderRadius: theme.radius.lg,
    borderWidth: 1,
    borderColor: c.hairline,
  },
  styleRowOn: {
    borderColor: c.hairlineStrong,
    backgroundColor: c.surfaceActive,
  },
  styleText: {
    flex: 1,
  },
  styleTitle: {
    fontSize: theme.font.label,
    fontWeight: '600',
    color: c.textSoft,
  },
  styleBlurb: {
    marginTop: 2,
    fontSize: theme.font.small,
    lineHeight: 17,
    color: c.textMuted,
  },
  you: {
    fontSize: theme.font.small,
    fontWeight: '700',
    color: c.text,
  },
}));
