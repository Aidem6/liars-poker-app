/**
 * Building blocks shared by the profile summary and the statistics page.
 */
import React, { useState } from 'react';
import { Pressable, StyleProp, Text, View, ViewStyle } from 'react-native';
import { Icon } from 'react-native-elements';
import { tabularNums, theme } from '@/constants/theme';
import { createStyles, useColors } from '@/hooks/useThemedStyles';
import { SegmentBar } from './charts';

export function Card({ children, style }: { children: React.ReactNode; style?: StyleProp<ViewStyle> }) {
  const styles = useStyles();
  return <View style={[styles.card, style]}>{children}</View>;
}

/**
 * A small icon and a muted name at the top of a card. With `help`, a question
 * mark at the end opens a short explanation under the name.
 */
export function CardHeader({ icon, label, help }: { icon: string; label: string; help?: string }) {
  const styles = useStyles();
  const c = useColors();
  const [open, setOpen] = useState(false);
  return (
    <View>
      <View style={styles.header}>
        <Icon name={icon} type="material-community" size={18} color={c.textMuted} />
        <Text style={styles.headerText} numberOfLines={1}>{label}</Text>
        {help ? (
          <Pressable
            onPress={() => setOpen((v) => !v)}
            hitSlop={12}
            accessibilityRole="button"
            accessibilityLabel={`What is ${label.toLowerCase()}?`}
            accessibilityState={{ expanded: open }}
          >
            <Icon
              name={open ? 'help-circle' : 'help-circle-outline'}
              type="material-community"
              size={18}
              color={open ? c.textSoft : c.textFaint}
            />
          </Pressable>
        ) : null}
      </View>
      {help && open ? <Text style={styles.help}>{help}</Text> : null}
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
  help,
  style,
}: {
  icon: string;
  label: string;
  help?: string;
  value: string;
  /** Smaller text after the value, such as "%". */
  unit?: string;
  bar?: { value: number | null; from: string; to: string };
  detail?: string;
  style?: StyleProp<ViewStyle>;
}) {
  const styles = useStyles();
  return (
    <View style={[styles.card, styles.tile, style]}>
      <CardHeader icon={icon} label={label} help={help} />
      <Text
        style={styles.tileValue}
        numberOfLines={1}
        adjustsFontSizeToFit
        accessibilityLabel={`${label}: ${value}${unit ?? ''}`}
      >
        {value}
        {unit ? <Text style={styles.tileUnit}>{unit}</Text> : null}
      </Text>
      <View style={styles.tileFoot}>
        {bar ? <SegmentBar value={bar.value} from={bar.from} to={bar.to} style={styles.tileBar} /> : null}
        {detail ? <Text style={styles.tileDetail} numberOfLines={1}>{detail}</Text> : null}
      </View>
    </View>
  );
}

/** A name and a number on one line, with a hairline under all but the last. */
export function Row({ label, value, last }: { label: string; value: string; last?: boolean }) {
  const styles = useStyles();
  return (
    <View style={[styles.row, !last && styles.rowLine]} accessible accessibilityLabel={`${label}: ${value}`}>
      <Text style={styles.rowLabel}>{label}</Text>
      <Text style={styles.rowValue} numberOfLines={1}>{value}</Text>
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
  help: {
    marginTop: 8,
    fontSize: theme.font.small,
    lineHeight: 17,
    color: c.textSoft,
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
