import { categoryFrom, detailOf, fitSecond, partsOf, splitIndex, stepFrom } from '@/components/game/BetCardPicker';
import { BET_CATEGORIES, figureIndex, figures } from '@/utils/bets';

const name = (index: number | null) => (index === null ? null : figures[index].name);

describe('swipe card', () => {
  it('steps one bet up or down, running on into the next hand type', () => {
    const aceHigh = figureIndex('high_card_A');
    expect(name(stepFrom(aceHigh, 1, 0))).toBe('pair_9');
    expect(name(stepFrom(figureIndex('pair_9'), -1, 0))).toBe('high_card_A');
  });

  it('stops at the lowest legal bet and at the top', () => {
    const first = figureIndex('pair_Q');
    expect(stepFrom(first, -1, first)).toBeNull();
    expect(stepFrom(figures.length - 1, 1, 0)).toBeNull();
  });

  it('keeps the rank when it changes hand type', () => {
    expect(name(categoryFrom(figureIndex('pair_K'), 1, 0))).toBe('two_pair_K_9');
    expect(name(categoryFrom(figureIndex('three_K'), -1, 0))).toBe('small_straight');
  });

  it('goes back to the bet last picked in a hand type', () => {
    const memory = { pair: figureIndex('pair_Q') };
    expect(name(categoryFrom(figureIndex('two_pair_A_K'), -1, 0, memory))).toBe('pair_Q');
  });

  it('offers no hand type below the lowest legal bet', () => {
    const first = figureIndex('pair_Q');
    expect(categoryFrom(first, -1, first)).toBeNull();
    expect(categoryFrom(figures.length - 1, 1, 0)).toBeNull();
  });

  it('picks the two ranks of two pair and full house apart', () => {
    const twoPair = BET_CATEGORIES.findIndex((category) => category.key === 'two_pair');
    const full = BET_CATEGORIES.findIndex((category) => category.key === 'full');
    expect(partsOf(figureIndex('full_A_K'))).toEqual([5, 4]);
    expect(name(splitIndex(full, 3, 4, 0))).toBe('full_Q_K');
    // Two pair names the higher pair first, and nothing below the lowest legal bet.
    expect(splitIndex(twoPair, 2, 3, 0)).toBeNull();
    expect(splitIndex(twoPair, 3, 0, figureIndex('two_pair_Q_T'))).toBeNull();
    // Raising a full house's three onto its pair's rank swaps them over.
    expect(fitSecond(full, 4, 4, 0, -1)).toBe(3);
    // Lowering two pair's higher pair takes the lower one down below it.
    expect(fitSecond(twoPair, 1, 3, 0)).toBe(0);
  });

  it('names what sets a bet apart within its hand type', () => {
    expect(detailOf('full_A_K')).toBe('Aces over kings');
    expect(detailOf('pair_Q')).toBe('Queens');
    expect(detailOf('high_card_J')).toBe('Jack high');
    expect(detailOf('flush_♠')).toBe('Spades');
    expect(detailOf('big_poker_♥')).toBe('Ten to ace, hearts');
  });
});
