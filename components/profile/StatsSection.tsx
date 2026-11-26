/**
 * Every Liar's Poker number counted on this device (utils/stats.ts), shown
 * on the statistics page. The profile shows the short version (StatsSummary).
 */
import React from 'react';
import { Text, View } from 'react-native';
import { tabularNums, theme } from '@/constants/theme';
import { createStyles, useColors } from '@/hooks/useThemedStyles';
import { betLabel, favoriteBet, formatDuration, ordinal, percent, playStyle, ratio, Stats } from '@/utils/stats';
import { ArcGauge } from './charts';
import { Card, CardHeader, Row, splitPercent, StatTile } from './StatCards';
import { NoGames } from './StatsSummary';

export function StatsSection({ stats }: { stats: Stats }) {
  const styles = useStyles();
  const c = useColors();

  if (stats.games === 0 && stats.deals === 0) return <NoGames />;

  const favorite = favoriteBet(stats);
  const style = playStyle(stats);
  const avgPlace = stats.games ? stats.placeSum / stats.games : null;
  const moves = stats.bets + stats.calls;

  return (
    <View style={styles.stack}>
      <Card>
        <CardHeader
          icon="cards-playing-outline"
          label="Games"
          help="Games you played to the end. An average place of 1.0 would mean you won every one."
        />
        <View style={styles.split}>
          <BigGauge value={ratio(stats.wins, stats.games)} label="Win rate" from={c.styleHonest} to={c.styleCheck} />
          <View style={styles.divider} />
          <View style={styles.rows}>
            <Row label="Played" value={String(stats.games)} />
            <Row label="Won" value={String(stats.wins)} />
            <Row label="Average place" value={avgPlace == null ? '–' : avgPlace.toFixed(1)} last />
          </View>
        </View>
        {stats.recent.length > 0 && (
          <View
            style={styles.recent}
            accessible
            accessibilityLabel={`Last games: ${stats.recent.map((g) => (g.won ? 'won' : ordinal(g.place))).join(', ')}`}
          >
            <Text style={styles.recentLabel}>Last games</Text>
            <View style={styles.recentRow}>
              {stats.recent.map((game, index) => (
                <View key={`${game.at}:${index}`} style={[styles.pill, game.won ? { backgroundColor: c.green } : styles.pillLost]}>
                  <Text style={[styles.pillText, game.won && { color: c.onPrimary }]}>{game.won ? 'W' : ordinal(game.place)}</Text>
                </View>
              ))}
            </View>
          </View>
        )}
      </Card>

      <Card>
        <CardHeader
          icon="hand-back-left-outline"
          label="Deals"
          help="Kept cards: deals you got through without taking a card. Knockouts: players sent home by a check against you or by you."
        />
        <View style={styles.split}>
          <BigGauge
            value={ratio(stats.deals - stats.dealsLost, stats.deals)}
            label="Kept cards"
            from={c.styleRaise}
            to={c.green}
          />
          <View style={styles.divider} />
          <View style={styles.rows}>
            <Row label="Played" value={String(stats.deals)} />
            <Row label="Lost" value={String(stats.dealsLost)} />
            <Row label="Knockouts" value={String(stats.knockouts)} last />
          </View>
        </View>
      </Card>

      <Card>
        <CardHeader
          icon="target"
          label="Checks"
          help="Check rate: how many of your moves were checks rather than bets. Liars caught: your checks that found a lie. Bets held: your bets that were there when checked."
        />
        <View style={styles.rings}>
          <SmallRing value={ratio(stats.calls, moves)} label="Check rate" color={c.styleCheck} />
          <SmallRing value={ratio(stats.callsRight, stats.calls)} label="Liars caught" color={c.green} />
          <SmallRing value={ratio(stats.betsCalled - stats.bluffsCaught, stats.betsCalled)} label="Bets held" color={c.styleHonest} />
        </View>
      </Card>

      <View style={styles.pair}>
        <StatTile icon="fire" label="Win streak"
          help="Games won in a row, counting up to your last game." value={String(stats.streak)} detail={`Best ${stats.bestStreak}`} />
        <StatTile icon="clock-outline" label="Time played"
          help="From the first deal to the end of each game you played." value={formatDuration(stats.playMs)} detail={`${stats.games} games`} />
      </View>
      <View style={styles.pair}>
        <StatTile icon="drama-masks" label="Caught bluffing"
          help="Times someone checked your bet and the cards were not there." value={String(stats.bluffsCaught)} detail={`${stats.betsCalled} bets checked`} />
        <StatTile icon="timer-sand" label="Timed out"
          help="Turns where the clock ran out and a move was made for you." value={String(stats.timeouts)} detail="Turns the clock played" />
      </View>

      <Card>
        <CardHeader icon="poker-chip" label="Bets" help="Boldest bet held: your highest bet that nobody caught." />
        <View style={styles.betRows}>
          <Row label="Bets made" value={String(stats.bets)} />
          <Row label="Boldest bet held" value={betLabel(stats.boldestSafeBet)} />
          <Row
            label="Favourite bet"
            value={favorite ? `${betLabel(favorite)} · ${stats.betCounts[favorite]}×` : '–'}
            last
          />
        </View>
      </Card>

      <Card>
        <CardHeader icon="compass-outline" label="Play style" />
        {style ? (
          <>
            <Text style={styles.styleTitle}>{style.title}</Text>
            <Text style={styles.styleBlurb}>{style.blurb}</Text>
            <Meter left="Raises" right="Checks" value={style.callShare} />
            <Meter left="Honest" right="Bluffs" value={style.bluffShare} />
          </>
        ) : (
          <Text style={styles.styleBlurb}>Play a few more games to find out what kind of liar you are.</Text>
        )}
      </Card>
    </View>
  );
}

function BigGauge({ value, label, from, to }: { value: number | null; label: string; from: string; to: string }) {
  const styles = useStyles();
  const { value: number, unit } = splitPercent(percent(value));
  return (
    <View style={styles.gaugeBox} accessible accessibilityLabel={`${label}: ${percent(value)}`}>
      <ArcGauge value={value} size={136} stroke={11} from={from} to={to} segments={4}>
        <Text style={styles.gaugeValue}>
          {number}
          {unit ? <Text style={styles.gaugeUnit}>{unit}</Text> : null}
        </Text>
        <Text style={styles.gaugeLabel}>{label}</Text>
      </ArcGauge>
    </View>
  );
}

function SmallRing({ value, label, color }: { value: number | null; label: string; color: string }) {
  const styles = useStyles();
  const { value: number, unit } = splitPercent(percent(value));
  return (
    <View style={styles.ring} accessible accessibilityLabel={`${label}: ${percent(value)}`}>
      <ArcGauge value={value} size={76} stroke={7} from={color} to={color}>
        <Text style={styles.ringValue}>
          {number}
          {unit ? <Text style={styles.ringUnit}>{unit}</Text> : null}
        </Text>
      </ArcGauge>
      <Text style={styles.ringLabel} numberOfLines={1}>{label}</Text>
    </View>
  );
}

function Meter({ left, right, value }: { left: string; right: string; value: number }) {
  const styles = useStyles();
  const position = Math.max(0, Math.min(1, value));
  return (
    <View style={styles.meter} accessible accessibilityLabel={`${left} to ${right}: ${Math.round(position * 100)}%`}>
      <View style={styles.meterLabels}>
        <Text style={styles.meterLabel}>{left}</Text>
        <Text style={styles.meterLabel}>{right}</Text>
      </View>
      <View style={styles.track}>
        <View style={[styles.fill, { width: `${position * 100}%` }]} />
        <View style={[styles.knob, { left: `${position * 100}%` }]} />
      </View>
    </View>
  );
}

const useStyles = createStyles((c) => ({
  stack: {
    gap: 12,
  },
  pair: {
    flexDirection: 'row',
    gap: 12,
  },
  split: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 12,
  },
  gaugeBox: {
    width: 148,
    alignItems: 'center',
  },
  gaugeValue: {
    fontSize: 38,
    lineHeight: 44,
    fontWeight: '600',
    letterSpacing: -0.5,
    color: c.text,
    ...tabularNums,
  },
  gaugeUnit: {
    fontSize: 18,
    letterSpacing: 0,
    color: c.textSoft,
  },
  gaugeLabel: {
    fontSize: theme.font.small,
    color: c.textMuted,
  },
  divider: {
    width: 1,
    alignSelf: 'stretch',
    marginHorizontal: 16,
    backgroundColor: c.hairline,
  },
  rows: {
    flex: 1,
    minWidth: 0,
  },
  betRows: {
    marginTop: 4,
  },
  recent: {
    marginTop: 16,
    paddingTop: 14,
    borderTopWidth: 1,
    borderTopColor: c.hairline,
  },
  recentLabel: {
    fontSize: theme.font.small,
    color: c.textMuted,
    marginBottom: 8,
  },
  recentRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  pill: {
    minWidth: 34,
    height: 26,
    paddingHorizontal: 6,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pillLost: {
    backgroundColor: c.control,
  },
  pillText: {
    fontSize: theme.font.small,
    fontWeight: '700',
    color: c.textSoft,
    ...tabularNums,
  },
  rings: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    marginTop: 16,
  },
  ring: {
    alignItems: 'center',
    gap: 6,
  },
  ringValue: {
    fontSize: 18,
    fontWeight: '600',
    color: c.text,
    ...tabularNums,
  },
  ringUnit: {
    fontSize: 12,
    color: c.textSoft,
  },
  ringLabel: {
    fontSize: theme.font.small,
    color: c.textMuted,
  },
  styleTitle: {
    marginTop: 12,
    fontSize: 20,
    fontWeight: '700',
    color: c.text,
  },
  styleBlurb: {
    marginTop: 4,
    fontSize: theme.font.body,
    lineHeight: 20,
    color: c.textSoft,
  },
  meter: {
    marginTop: 14,
  },
  meterLabels: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 6,
  },
  meterLabel: {
    fontSize: theme.font.small,
    color: c.textMuted,
  },
  track: {
    height: 6,
    borderRadius: 3,
    backgroundColor: c.track,
  },
  fill: {
    height: 6,
    borderRadius: 3,
    backgroundColor: c.textFaint,
  },
  knob: {
    position: 'absolute',
    top: -4,
    width: 14,
    height: 14,
    marginLeft: -7,
    borderRadius: 7,
    backgroundColor: c.text,
    borderWidth: 2,
    borderColor: c.surface,
  },
}));

export default StatsSection;
