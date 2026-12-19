/**
 * The rules at a glance, in a sheet from the bottom: what you can do on your
 * turn, who takes a card after a check, how to use the bet picker and the
 * eleven hands with their cards. Made to be opened mid-game and read in a few
 * seconds; the full tour is one tap away. English or Polish.
 */
import React, { useState } from 'react';
import { Platform, Pressable, Text, View } from 'react-native';
import { router } from 'expo-router';
import * as Haptics from 'expo-haptics';
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { BottomSheet } from '@/components/ui/BottomSheet';
import { Button } from '@/components/ui/Button';
import { PlayingCard } from '@/components/ui/PlayingCard';
import { tabularNums, theme } from '@/constants/theme';
import { createStyles, useColors } from '@/hooks/useThemedStyles';
import { LADDER } from '@/utils/tutorial';

interface InstructionsModalProps {
  visible: boolean;
  onClose: () => void;
  /** Holding this many cards puts a player out at this table (so everyone has one life fewer), when opened from a game. */
  outAt?: number;
  /** Cards dealt this deal, when opened from a game. */
  cardsInPlay?: number;
  /** Offer the full tour. Off when the sheet is opened from the tour itself. */
  showTour?: boolean;
}

type Language = 'en' | 'pl';

const plural = (count: number, one: string, many: string) => (count === 1 ? one : many);
/** 1 życie, 2–4 życia, 5 żyć. */
const plLives = (n: number) =>
  n === 1 ? 'życie' : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 12 || n % 100 > 14) ? 'życia' : 'żyć';

const TEXT = {
  en: {
    title: 'How to play',
    switchTo: 'PL',
    switchLabel: 'Po polsku',
    thisTable: 'This table',
    outAt: (n: number) => `${n - 1} ${plural(n - 1, 'life', 'lives')} each`,
    inPlay: (n: number) => `${n} ${plural(n, 'card', 'cards')} in play`,
    yourTurn: 'On your turn',
    betTitle: 'Bet higher',
    betText: 'A better kind of hand, or the same kind with higher cards.',
    checkTitle: 'Check',
    checkText: "You don't believe the last bet. Everyone shows their cards.",
    countAll: 'A bet is about every card on the table together, yours too.',
    afterCheck: 'After a check',
    there: 'The bet is there',
    thereLoser: 'Whoever checked takes a card',
    notThere: "It isn't there",
    notThereLoser: 'Whoever bet takes a card',
    outLine: (outAt?: number) =>
      outAt
        ? `Every card you take costs a life. You start with ${outAt - 1}; lose the last one and you're out. The last player left wins.`
        : "Hold too many cards and you're out: 7 with 2 players, 5 with 3, 4 with 4 or more. The last player left wins.",
    picking: 'Picking a bet',
    demoBet: 'Bet on the table: pair of jacks',
    steps: [
      'Tap a hand type in the top row. Crossed-out types are too low to beat the bet on the table.',
      'Tap the cards you want to bet. Two pair and full house take two taps: one rank, then the other.',
      'Tap Bet. You can change your mind until then.',
    ],
    hands: 'Hands, lowest to highest',
    handNames: LADDER.map((hand) => hand.name),
    handDetails: LADDER.map((hand) => hand.detail),
    unlike: 'Unlike regular poker: straights rank below three of a kind, and a flush beats four of a kind.',
    categories: ['High card', 'Pair', 'Two pair'],
    tour: 'Full tutorial',
    done: 'Done',
  },
  pl: {
    title: 'Jak grać',
    switchTo: 'EN',
    switchLabel: 'In English',
    thisTable: 'Ten stół',
    outAt: (n: number) => `Każdy ma ${n - 1} ${plLives(n - 1)}`,
    inPlay: (n: number) => `${n} ${n === 1 ? 'karta' : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 12 || n % 100 > 14) ? 'karty' : 'kart'} w grze`,
    yourTurn: 'Twój ruch',
    betTitle: 'Przebij',
    betText: 'Lepszy układ albo ten sam układ z wyższymi kartami.',
    checkTitle: 'Sprawdź',
    checkText: 'Nie wierzysz w ostatni zakład. Wszyscy pokazują karty.',
    countAll: 'Zakład dotyczy wszystkich kart na stole razem, także twoich.',
    afterCheck: 'Po sprawdzeniu',
    there: 'Układ jest',
    thereLoser: 'Sprawdzający dostaje kartę',
    notThere: 'Układu nie ma',
    notThereLoser: 'Obstawiający dostaje kartę',
    outLine: (outAt?: number) =>
      outAt
        ? `Każda wzięta karta to jedno życie mniej. Zaczynasz z ${outAt - 1}, a gdy stracisz ostatnie, odpadasz. Wygrywa ostatni gracz przy stole.`
        : 'Za dużo kart i odpadasz: 7 przy 2 graczach, 5 przy 3, 4 od 4 graczy. Wygrywa ostatni gracz przy stole.',
    picking: 'Jak obstawić',
    demoBet: 'Na stole: para waletów',
    steps: [
      'Wybierz rodzaj układu w górnym rzędzie. Przekreślone są za niskie, żeby przebić zakład.',
      'Dotknij karty, które obstawiasz. Dwie pary i full wybierasz w dwóch krokach: jedna ranga, potem druga.',
      'Dotknij Bet. Do tego momentu możesz zmienić zdanie.',
    ],
    hands: 'Układy od najniższego',
    handNames: [
      'Wysoka karta',
      'Para',
      'Dwie pary',
      'Mały strit',
      'Duży strit',
      'Trójka',
      'Full',
      'Kareta',
      'Kolor',
      'Mały poker',
      'Duży poker',
    ],
    handDetails: [
      'Co najmniej jedna karta danej rangi',
      'Dwie karty tej samej rangi',
      'Dwie różne pary',
      'Od dziewiątki do króla, dowolne kolory',
      'Od dziesiątki do asa, dowolne kolory',
      'Trzy karty tej samej rangi',
      'Trójka i para',
      'Wszystkie cztery karty danej rangi',
      'Pięć kart w jednym kolorze',
      'Mały strit w jednym kolorze',
      'Duży strit w jednym kolorze',
    ],
    unlike: 'Inaczej niż w zwykłym pokerze: strity są niżej niż trójka, a kolor bije karetę.',
    categories: ['Wysoka', 'Para', 'Dwie pary'],
    tour: 'Pełny samouczek',
    done: 'Gotowe',
  },
};

const tap = () => {
  if (Platform.OS !== 'web') Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
};

export function InstructionsModal({ visible, onClose, outAt, cardsInPlay, showTour = true }: InstructionsModalProps) {
  const styles = useStyles();
  const c = useColors();
  const [language, setLanguage] = useState<Language>('en');
  const t = TEXT[language];

  const openTour = () => {
    tap();
    onClose();
    router.push('/how-to-play');
  };

  return (
    <BottomSheet visible={visible} onClose={onClose} accessibilityLabel={t.title}>
      <View style={styles.header}>
        <Text style={styles.title} accessibilityRole="header">
          {t.title}
        </Text>
        <Pressable
          onPress={() => {
            tap();
            setLanguage(language === 'en' ? 'pl' : 'en');
          }}
          hitSlop={8}
          style={styles.language}
          accessibilityRole="button"
          accessibilityLabel={t.switchLabel}
        >
          <Text style={styles.languageText}>{t.switchTo}</Text>
        </Pressable>
      </View>

      {outAt ? (
        <View style={styles.tableStrip} accessible accessibilityLabel={`${t.thisTable}: ${t.outAt(outAt)}${cardsInPlay ? `, ${t.inPlay(cardsInPlay)}` : ''}`}>
          <MaterialIcons name="style" size={16} color={c.textMuted} />
          <Text style={styles.tableStripText}>
            <Text style={styles.strong}>{t.outAt(outAt)}</Text>
            {cardsInPlay ? `  ·  ${t.inPlay(cardsInPlay)}` : ''}
          </Text>
        </View>
      ) : null}

      <Label first>{t.yourTurn}</Label>
      <View style={styles.moves}>
        <View style={styles.move}>
          <View style={styles.moveIcon}>
            <MaterialIcons name="arrow-upward" size={18} color={c.text} />
          </View>
          <Text style={styles.moveTitle}>{t.betTitle}</Text>
          <Text style={styles.moveText}>{t.betText}</Text>
        </View>
        <View style={styles.move}>
          <View style={styles.moveIcon}>
            <MaterialIcons name="visibility" size={18} color={c.text} />
          </View>
          <Text style={styles.moveTitle}>{t.checkTitle}</Text>
          <Text style={styles.moveText}>{t.checkText}</Text>
        </View>
      </View>
      <Text style={styles.note}>{t.countAll}</Text>

      <Label>{t.afterCheck}</Label>
      <View style={styles.card}>
        <Outcome icon="check-circle" color={c.green} title={t.there} text={t.thereLoser} />
        <View style={styles.divider} />
        <Outcome icon="cancel" color={c.red} title={t.notThere} text={t.notThereLoser} />
      </View>
      <View style={styles.outRow}>
        <View style={styles.outCards} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
          <PlayingCard variant="back" size="sm" />
          <PlayingCard variant="penalty" rank="+1" size="sm" />
        </View>
        <Text style={[styles.note, styles.flex, styles.noteTight]}>{t.outLine(outAt)}</Text>
      </View>

      <Label>{t.picking}</Label>
      <PickerSketch caption={t.demoBet} categories={t.categories} />
      <View style={styles.steps}>
        {t.steps.map((step, index) => (
          <View key={index} style={styles.step}>
            <View style={styles.stepNumber}>
              <Text style={styles.stepNumberText}>{index + 1}</Text>
            </View>
            <Text style={styles.stepText}>{step}</Text>
          </View>
        ))}
      </View>

      <Label>{t.hands}</Label>
      <View style={styles.card}>
        {LADDER.map((hand, index) => (
          <View
            key={hand.name}
            style={[styles.handRow, index > 0 && styles.handDivider]}
            accessible
            accessibilityLabel={`${index + 1}. ${t.handNames[index]}. ${t.handDetails[index]}`}
          >
            <Text style={styles.handNumber}>{index + 1}</Text>
            <View style={styles.flex}>
              <Text style={styles.handName}>{t.handNames[index]}</Text>
              <Text style={styles.handDetail} numberOfLines={1}>
                {t.handDetails[index]}
              </Text>
            </View>
            <View style={styles.handCards}>
              {hand.cards.map((card, at) => (
                <PlayingCard key={at} rank={card.rank} suit={card.suit} size="xs" />
              ))}
            </View>
          </View>
        ))}
      </View>
      <Text style={styles.note}>{t.unlike}</Text>

      <View style={styles.footer}>
        {showTour && <Button label={t.tour} variant="secondary" onPress={openTour} style={styles.flex} />}
        <Button label={t.done} variant={showTour ? 'primary' : 'secondary'} onPress={onClose} style={styles.flex} />
      </View>
    </BottomSheet>
  );
}

function Label({ children, first }: { children: string; first?: boolean }) {
  const styles = useStyles();
  return (
    <Text style={[styles.label, first && styles.labelFirst]} accessibilityRole="header">
      {children}
    </Text>
  );
}

function Outcome({ icon, color, title, text }: { icon: 'check-circle' | 'cancel'; color: string; title: string; text: string }) {
  const styles = useStyles();
  const c = useColors();
  return (
    <View style={styles.outcome} accessible accessibilityLabel={`${title}: ${text}`}>
      <MaterialIcons name={icon} size={18} color={color} />
      <Text style={styles.outcomeTitle}>{title}</Text>
      <MaterialIcons name="arrow-forward" size={14} color={c.textFaint} />
      <Text style={styles.outcomeText}>{text}</Text>
    </View>
  );
}

/**
 * A still picture of the bet picker in the game: the row of hand types with
 * the ones that are too low crossed out, and the bets of the chosen type as
 * cards, one of them picked.
 */
function PickerSketch({ caption, categories }: { caption: string; categories: string[] }) {
  const styles = useStyles();
  return (
    <View style={styles.sketch} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
      <Text style={styles.sketchCaption}>{caption}</Text>
      <View style={styles.sketchSegment}>
        {categories.map((label, index) => (
          <View key={label} style={[styles.sketchChip, index === 1 && styles.sketchChipSelected]}>
            <Text
              style={[
                styles.sketchChipText,
                index === 0 && styles.sketchChipExhausted,
                index === 1 && styles.sketchChipTextSelected,
              ]}
            >
              {label}
            </Text>
          </View>
        ))}
        <Text style={styles.sketchMore}>…</Text>
      </View>
      <View style={styles.sketchOptions}>
        {['Q', 'K', 'A'].map((rank, index) => (
          <View key={rank} style={[styles.sketchOption, index === 0 && styles.sketchOptionSelected]}>
            <PlayingCard rank={rank} size="md" />
            <PlayingCard rank={rank} size="md" />
          </View>
        ))}
      </View>
    </View>
  );
}

const useStyles = createStyles((c) => ({
  flex: {
    flex: 1,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 4,
  },
  title: {
    flex: 1,
    fontSize: theme.font.title,
    fontWeight: '600',
    letterSpacing: -0.3,
    color: c.text,
  },
  language: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: theme.radius.sm,
    backgroundColor: c.control,
  },
  languageText: {
    fontSize: 13,
    fontWeight: '600',
    color: c.text,
  },
  tableStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: theme.space.md,
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: theme.radius.md,
    backgroundColor: c.surface,
  },
  tableStripText: {
    flex: 1,
    fontSize: theme.font.body,
    color: c.textSoft,
    ...tabularNums,
  },
  strong: {
    fontWeight: '600',
    color: c.text,
  },
  label: {
    marginTop: 26,
    marginBottom: 10,
    fontSize: theme.font.small,
    fontWeight: '600',
    color: c.textMuted,
    textTransform: 'uppercase',
    letterSpacing: 0.6,
  },
  labelFirst: {
    marginTop: 18,
  },
  note: {
    marginTop: 10,
    fontSize: 13,
    lineHeight: 19,
    color: c.textMuted,
  },
  noteTight: {
    marginTop: 0,
  },
  // On your turn
  moves: {
    flexDirection: 'row',
    gap: 8,
  },
  move: {
    flex: 1,
    padding: 12,
    borderRadius: theme.radius.lg,
    backgroundColor: c.surface,
    borderWidth: 1,
    borderColor: c.hairline,
  },
  moveIcon: {
    width: 30,
    height: 30,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: c.control,
    marginBottom: 8,
  },
  moveTitle: {
    fontSize: theme.font.label,
    fontWeight: '600',
    color: c.text,
  },
  moveText: {
    marginTop: 3,
    fontSize: 13,
    lineHeight: 18,
    color: c.textSoft,
  },
  // After a check
  card: {
    borderRadius: theme.radius.lg,
    borderWidth: 1,
    borderColor: c.hairline,
    backgroundColor: c.surface,
  },
  divider: {
    height: 1,
    backgroundColor: c.hairline,
  },
  outcome: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 6,
    paddingVertical: 12,
    paddingHorizontal: 12,
  },
  outcomeTitle: {
    fontSize: theme.font.body,
    fontWeight: '600',
    color: c.text,
  },
  outcomeText: {
    flexShrink: 1,
    fontSize: theme.font.body,
    color: c.textSoft,
  },
  outRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginTop: 12,
  },
  outCards: {
    flexDirection: 'row',
    gap: 3,
  },
  // Picking a bet
  sketch: {
    gap: 10,
    paddingVertical: 14,
    paddingHorizontal: 12,
    borderRadius: theme.radius.lg,
    borderWidth: 1,
    borderColor: c.hairline,
    backgroundColor: c.bg,
    overflow: 'hidden',
  },
  sketchCaption: {
    fontSize: theme.font.small,
    color: c.textMuted,
  },
  sketchSegment: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 2,
    padding: 3,
    borderRadius: theme.radius.md,
    backgroundColor: c.surface,
  },
  sketchChip: {
    paddingVertical: 6,
    paddingHorizontal: 10,
    borderRadius: theme.radius.sm,
  },
  sketchChipSelected: {
    backgroundColor: c.surfaceActive,
  },
  sketchChipText: {
    fontSize: theme.font.small,
    color: c.textMuted,
  },
  sketchChipTextSelected: {
    color: c.text,
    fontWeight: '600',
  },
  sketchChipExhausted: {
    color: c.textFaint,
    textDecorationLine: 'line-through',
  },
  sketchMore: {
    paddingHorizontal: 6,
    fontSize: theme.font.small,
    color: c.textFaint,
  },
  sketchOptions: {
    flexDirection: 'row',
    gap: 4,
  },
  sketchOption: {
    flexDirection: 'row',
    gap: 2,
    padding: 4,
    borderRadius: 10,
    borderWidth: 1.5,
    borderColor: 'transparent',
  },
  sketchOptionSelected: {
    borderColor: c.text,
  },
  steps: {
    gap: 10,
    marginTop: 12,
  },
  step: {
    flexDirection: 'row',
    gap: 10,
  },
  stepNumber: {
    width: 22,
    height: 22,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: c.control,
  },
  stepNumberText: {
    fontSize: theme.font.small,
    fontWeight: '600',
    color: c.text,
    ...tabularNums,
  },
  stepText: {
    flex: 1,
    fontSize: theme.font.body,
    lineHeight: 20,
    color: c.textSoft,
  },
  // Hands
  handRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 9,
    paddingHorizontal: 12,
  },
  handDivider: {
    borderTopWidth: 1,
    borderTopColor: c.hairline,
  },
  handNumber: {
    width: 18,
    fontSize: theme.font.small,
    color: c.textFaint,
    ...tabularNums,
  },
  handName: {
    fontSize: theme.font.body,
    fontWeight: '500',
    color: c.text,
  },
  handDetail: {
    fontSize: theme.font.small,
    color: c.textMuted,
    marginTop: 1,
  },
  handCards: {
    flexDirection: 'row',
    gap: 2,
  },
  footer: {
    flexDirection: 'row',
    gap: theme.space.sm,
    marginTop: theme.space.xl,
  },
}));
