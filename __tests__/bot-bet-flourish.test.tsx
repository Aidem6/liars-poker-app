import React from 'react';
import { act, render } from '@testing-library/react-native';
import TableView, { TablePlayer } from '@/components/game/TableView';

// The robot's picture moves for one play each time a bot makes a new bet.
const bot = (last_bet: string): TablePlayer => ({
  id: 'b1',
  name: 'Bolt',
  isYourTurn: false,
  hand_count: 1,
  last_bet,
  is_active: true,
  avatar: '🤖',
  isBot: true,
});

const table = (player: TablePlayer, bettorId?: string) => (
  <TableView opponents={[player]} trail={[]} outAt={4} bettorId={bettorId} betName={player.last_bet || null} />
);

/** The moving picture is drawn with expo-image, the still one with React Native's Image. */
const moving = (utils: ReturnType<typeof render>) =>
  utils.UNSAFE_root.findAll((node) => node.props?.contentFit === 'contain').length > 0;

describe('bot bet flourish', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  it('plays when a bot bets, then goes still', () => {
    const utils = render(table(bot('')));
    expect(moving(utils)).toBe(false);
    utils.rerender(table(bot('pair_9'), 'b1'));
    expect(moving(utils)).toBe(true);
    act(() => jest.advanceTimersByTime(2300));
    expect(moving(utils)).toBe(false);
  });

  it('stays still for a bet already on the table when the seat appears', () => {
    const utils = render(table(bot('pair_9'), 'b1'));
    expect(moving(utils)).toBe(false);
  });

  it('stays still for a person', () => {
    const person = { ...bot(''), isBot: false, avatar: '🙂' };
    const utils = render(table(person));
    utils.rerender(table({ ...person, last_bet: 'pair_9' }, 'b1'));
    expect(moving(utils)).toBe(false);
  });
});
