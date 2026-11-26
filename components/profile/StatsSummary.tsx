/**
 * The short version of the statistics on the profile: the play style map,
 * four key numbers, and a way into the full page (app/stats.tsx).
 */
import React from 'react';
import { Text, View } from 'react-native';
import { router } from 'expo-router';
import { Button } from '@/components/ui/Button';
import { theme } from '@/constants/theme';
import { createStyles, useColors } from '@/hooks/useThemedStyles';
import { formatDuration, percent, playStyle, ratio, Stats } from '@/utils/stats';
import { Card, CardHeader, splitPercent, StatTile } from './StatCards';
import { StyleMap } from './StyleMap';

export function StatsSummary({ stats }: { stats: Stats }) {
  const styles = useStyles();
  const c = useColors();

  if (stats.games === 0 && stats.deals === 0) return <NoGames />;

  const style = playStyle(stats);
  const winRate = ratio(stats.wins, stats.games);
  const caught = ratio(stats.callsRight, stats.calls);
  const held = ratio(stats.betsCalled - stats.bluffsCaught, stats.betsCalled);

  return (
    <View style={styles.stack}>
      <Card>
        <CardHeader
          icon="compass-outline"
          label="Play style"
          help="Up means you check more, down means you raise more. Left means your bets hold up when checked, right means they often get caught."
        />
        <View style={styles.map}>
          <StyleMap style={style} />
        </View>
        <Text style={styles.blurb}>
          {style ? style.blurb : 'Play a few more games to find out what kind of liar you are.'}
        </Text>
      </Card>

      <View style={styles.pair}>
        <StatTile
          icon="trophy-outline"
          label="Win rate"
          help="Games you won, out of the games you played to the end."
          {...splitPercent(percent(winRate))}
          bar={{ value: winRate, from: c.styleHonest, to: c.styleCheck }}
          detail={`${stats.wins} of ${stats.games} games`}
        />
        <StatTile
          icon="clock-outline"
          label="Time played"
          help="From the first deal to the end of each game you played."
          value={formatDuration(stats.playMs)}
          detail={`${stats.deals} deals`}
        />
      </View>
      <View style={styles.pair}>
        <StatTile
          icon="eye-outline"
          label="Liars caught"
          help="When you checked a bet, how often it turned out to be a lie."
          {...splitPercent(percent(caught))}
          bar={{ value: caught, from: c.styleCheck, to: c.green }}
          detail={`${stats.callsRight} of ${stats.calls} checks`}
        />
        <StatTile
          icon="shield-check-outline"
          label="Bets held"
          help="When someone checked your bet, how often the cards were really there."
          {...splitPercent(percent(held))}
          bar={{ value: held, from: c.styleHonest, to: c.green }}
          detail={`${stats.betsCalled - stats.bluffsCaught} of ${stats.betsCalled} checked`}
        />
      </View>

      <Button label="See more statistics" variant="secondary" size="lg" onPress={() => router.push('/stats')} />
    </View>
  );
}

export function NoGames() {
  const styles = useStyles();
  return (
    <Card style={styles.empty}>
      <Text style={styles.emptyEmoji}>🃏</Text>
      <Text style={styles.emptyTitle}>No games yet</Text>
      <Text style={styles.emptyText}>Play a game and your numbers show up here.</Text>
      <Button label="Find a table" size="md" variant="secondary" onPress={() => router.navigate('/')} style={styles.emptyAction} />
    </Card>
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
  map: {
    marginTop: 16,
  },
  blurb: {
    marginTop: 16,
    fontSize: theme.font.body,
    lineHeight: 20,
    color: c.textSoft,
    textAlign: 'center',
  },
  empty: {
    alignItems: 'center',
    paddingVertical: 28,
  },
  emptyEmoji: {
    fontSize: 34,
    lineHeight: 42,
    marginBottom: 8,
  },
  emptyTitle: {
    fontSize: theme.font.label,
    fontWeight: '600',
    color: c.text,
  },
  emptyText: {
    marginTop: 4,
    fontSize: theme.font.body,
    color: c.textMuted,
    textAlign: 'center',
  },
  emptyAction: {
    marginTop: 16,
    paddingHorizontal: 20,
  },
}));

export default StatsSummary;
