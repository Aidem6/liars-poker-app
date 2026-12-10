/**
 * Building blocks shared by the profile summary and the statistics page.
 */
import React, { createContext, useContext, useState } from 'react';
import { Pressable, StyleProp, Text, View, ViewStyle } from 'react-native';
import { Icon } from 'react-native-elements';
import { PressableScale } from '@/components/ui/Button';
import { tabularNums, theme } from '@/constants/theme';
import { createStyles, useColors } from '@/hooks/useThemedStyles';
import { countUp, SegmentBar, useReveal } from './charts';
import { StatInfo, StatInfoSheet } from './StatInfo';

/** Opens the explanation drawer of the card a header sits in. */
const OpenInfo = createContext<(() => void) | null>(null);

/**
 * A rounded panel. With `info`, tapping it (or the question mark in its
 * header) opens a drawer that explains the numbers.
 */
export function Card({ children, style, info }: { children: React.ReactNode; style?: StyleProp<ViewStyle>; info?: StatInfo }) {
  const styles = useStyles();
  const [open, setOpen] = useState(false);
  if (!info) return <View style={[styles.card, style]}>{children}</View>;
  return (
    <>
      {/* Screen readers use the question mark button instead; the card itself stays readable. */}
      <PressableScale style={[styles.card, style]} hoverStyle={styles.cardHover} onPress={() => setOpen(true)} accessible={false}>
        <OpenInfo.Provider value={() => setOpen(true)}>{children}</OpenInfo.Provider>
      </PressableScale>
      <StatInfoSheet info={info} visible={open} onClose={() => setOpen(false)} />
    </>
  );
}

/** A small icon and a muted name at the top of a card, and a question mark when the card explains itself. */
export function CardHeader({ icon, label }: { icon: string; label: string }) {
  const styles = useStyles();
  const c = useColors();
  const openInfo = useContext(OpenInfo);
  return (
    <View style={styles.header}>
      <Icon name={icon} type="material-community" size={18} color={c.textMuted} />
      <Text style={styles.headerText} numberOfLines={1}>{label}</Text>
      {openInfo ? (
        <Pressable onPress={openInfo} hitSlop={12} accessibilityRole="button" accessibilityLabel={`About ${label.toLowerCase()}`}>
          <Icon name="help-circle-outline" type="material-community" size={18} color={c.textFaint} />
        </Pressable>
      ) : null}
    </View>
  );
}

/** One number with its name, an optional bar, and a short line under it. */
export function StatTile({
  icon,
  label,
  value,
  unit,
  bar,
  detail,
  info,
  style,
}: {
  icon: string;
  label: string;
  value: string;
  /** Smaller text after the value, such as "%". */
  unit?: string;
  bar?: { value: number | null; from: string; to: string };
  detail?: string;
  info?: StatInfo;
  style?: StyleProp<ViewStyle>;
}) {
  const styles = useStyles();
  const progress = useReveal();
  return (
    <Card style={[styles.tile, style]} info={info}>
      <CardHeader icon={icon} label={label} />
      <Text
        style={styles.tileValue}
        numberOfLines={1}
        adjustsFontSizeToFit
        accessibilityLabel={`${label}: ${value}${unit ?? ''}`}
      >
        {countUp(value, progress)}
        {unit ? <Text style={styles.tileUnit}>{unit}</Text> : null}
      </Text>
      <View style={styles.tileFoot}>
        {bar ? <SegmentBar value={bar.value} from={bar.from} to={bar.to} progress={progress} style={styles.tileBar} /> : null}
        {detail ? <Text style={styles.tileDetail} numberOfLines={1}>{detail}</Text> : null}
      </View>
    </Card>
  );
}

/** A name and a number on one line, with a hairline under all but the last. */
export function Row({ label, value, last }: { label: string; value: string; last?: boolean }) {
  const styles = useStyles();
  const progress = useReveal(700);
  return (
    <View style={[styles.row, !last && styles.rowLine]} accessible accessibilityLabel={`${label}: ${value}`}>
      <Text style={styles.rowLabel}>{label}</Text>
      <Text style={styles.rowValue} numberOfLines={1}>{countUp(value, progress)}</Text>
    </View>
  );
}

/** Splits "30%" into the number and the sign, so the sign can sit smaller. */
export function splitPercent(text: string): { value: string; unit?: string } {
  return text.endsWith('%') ? { value: text.slice(0, -1), unit: '%' } : { value: text };
}

const useStyles = createStyles((c) => ({
  card: {
    backgroundColor: c.surface,
    borderRadius: theme.radius.xl,
    borderWidth: 1,
    borderColor: c.hairline,
    padding: theme.space.lg,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  headerText: {
    flex: 1,
    fontSize: theme.font.label,
    fontWeight: '500',
    color: c.textMuted,
  },
  cardHover: {
    backgroundColor: c.surfaceRaised,
  },
  tile: {
    flex: 1,
    minWidth: 0,
  },
  tileValue: {
    marginTop: 10,
    fontSize: 34,
    lineHeight: 40,
    fontWeight: '600',
    letterSpacing: -0.5,
    color: c.text,
    ...tabularNums,
  },
  tileUnit: {
    fontSize: 18,
    fontWeight: '600',
    letterSpacing: 0,
    color: c.textSoft,
  },
  tileFoot: {
    marginTop: 'auto',
    paddingTop: 10,
    gap: 8,
  },
  tileBar: {
    marginTop: 2,
  },
  tileDetail: {
    fontSize: theme.font.small,
    color: c.textMuted,
    ...tabularNums,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    paddingVertical: 12,
  },
  rowLine: {
    borderBottomWidth: 1,
    borderBottomColor: c.hairline,
  },
  rowLabel: {
    fontSize: theme.font.label,
    color: c.textMuted,
  },
  rowValue: {
    flexShrink: 1,
    fontSize: theme.font.label,
    fontWeight: '600',
    color: c.text,
    textAlign: 'right',
    ...tabularNums,
  },
}));
