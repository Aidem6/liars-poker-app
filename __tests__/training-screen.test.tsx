/**
 * The Training screen: the real game screen playing a real training game on
 * this phone, with no server and no clock.
 */
import React from 'react';
import { render, act, fireEvent } from '@testing-library/react-native';

jest.mock('expo-router', () => ({
  useLocalSearchParams: jest.fn(() => ({})),
  useNavigation: jest.fn(() => ({ setOptions: jest.fn() })),
  useRouter: jest.fn(() => ({ push: jest.fn(), back: jest.fn() })),
  router: { push: jest.fn(), back: jest.fn(), replace: jest.fn(), canGoBack: jest.fn(() => true) },
}));

jest.mock('expo-haptics', () => ({
  impactAsync: jest.fn(),
  ImpactFeedbackStyle: { Light: 'light', Medium: 'medium', Heavy: 'heavy' },
}));

jest.mock('expo-secure-store', () => ({
  getItemAsync: jest.fn(() => Promise.resolve(null)),
  setItemAsync: jest.fn(() => Promise.resolve()),
  deleteItemAsync: jest.fn(() => Promise.resolve()),
}));

jest.mock('react-native-safe-area-context', () => {
  const { View } = require('react-native');
  return {
    SafeAreaView: View,
    SafeAreaProvider: View,
    useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
  };
});

// Draw the menu next to the table so its buttons can be pressed.
jest.mock('react-native-drawer-layout', () => ({
  Drawer: ({ children, renderDrawerContent }: { children: React.ReactNode; renderDrawerContent: () => React.ReactNode }) => {
    const React = require('react');
    return React.createElement(React.Fragment, null, renderDrawerContent(), children);
  },
}));

jest.mock('react-native-elements', () => ({
  Icon: () => null,
}));

jest.mock('../app/components/feedback/FeedbackModal', () => ({
  FeedbackModal: () => null,
}));

jest.mock('../app/components/instructions/InstructionsModal', () => ({
  InstructionsModal: () => null,
}));

import AsyncStorage from '@react-native-async-storage/async-storage';
import { router } from 'expo-router';
import TrainingScreen from '../app/training';
import { ThemeProvider } from '../app/lib/ThemeContext';
import { ME, trainingClient, trainingSave } from '../training/session';

const game = () => (trainingClient as any).session.game;

beforeEach(async () => {
  jest.useFakeTimers();
  await AsyncStorage.setItem('@liars_poker_username', 'Ada');
});

afterEach(async () => {
  await trainingClient.leaveRoom();
  jest.useRealTimers();
});

async function open() {
  const utils = render(
    <ThemeProvider>
      <TrainingScreen />
    </ThemeProvider>,
  );
  await act(async () => {});
  return utils;
}

/** Let time pass until the game needs you. */
async function untilYourMove() {
  for (let i = 0; i < 30; i++) {
    const g = game();
    if (g.currentId === ME || g.phase === 'reveal') return;
    await act(async () => {
      jest.advanceTimersByTime(500);
    });
  }
  throw new Error('the bots never got to you');
}

describe('Training screen', () => {
  it('plays against bots with no clock, no connection dot and no reactions', async () => {
    trainingClient.start({ mode: 'full', bots: 2 });
    const { getByText, queryByLabelText, queryByText } = await open();

    expect(getByText('Deal 1')).toBeTruthy();
    expect(getByText('End game')).toBeTruthy();
    expect(getByText('Back to home')).toBeTruthy();
    expect(queryByLabelText('Send a reaction')).toBeNull();
    expect(queryByText(/Reconnecting|Connecting/)).toBeNull();

    await untilYourMove();
    const before = JSON.stringify(game().toData());
    // An hour later nothing has moved without you.
    await act(async () => {
      jest.advanceTimersByTime(60 * 60 * 1000);
    });
    expect(JSON.stringify(game().toData())).toBe(before);
    expect(game().deadline).toBeNull();
  });

  it('takes your check, shows the result, and deals again when you are ready', async () => {
    trainingClient.start({ mode: 'full', bots: 1 });
    const { getByText } = await open();
    // Make sure there is a bet to check: if you open the deal, bet, then wait for the bot.
    for (let i = 0; i < 10 && !(game().currentId === ME && game().bets.length); i++) {
      if (game().currentId === ME) await act(async () => void (await trainingClient.act('bet', 'high_card_9')));
      await act(async () => {
        jest.advanceTimersByTime(1500);
      });
      if (game().phase !== 'betting') {
        // The bot checked first; go to the next deal and try again.
        if (game().phase === 'over') return;
        await act(async () => void (await trainingClient.act('ready')));
      }
    }
    expect(game().currentId).toBe(ME);
    const deal = game().deal_no;
    fireEvent.press(getByText('Check'));
    await act(async () => {});
    expect(['reveal', 'over']).toContain(game().phase);
    if (game().phase === 'over') return;
    // The verdict plays out, then the button works.
    await act(async () => {
      jest.advanceTimersByTime(10000);
    });
    fireEvent.press(getByText(/^Next deal/));
    await act(async () => {});
    expect(game().deal_no).toBe(deal + 1);
  });

  it('keeps the game when you go back home, and ends it when you end it', async () => {
    trainingClient.start({ mode: 'mini', bots: 3 });
    const { getByText } = await open();
    fireEvent.press(getByText('Back to home'));
    expect(trainingSave.get()).not.toBeNull();
    fireEvent.press(getByText('End game'));
    expect(trainingSave.get()).toBeNull();
    expect(router.back).toHaveBeenCalled();
  });
});
