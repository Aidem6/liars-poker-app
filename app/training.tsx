/**
 * Training: you against bots on this phone (see training/session.ts). The usual
 * game screen, playing through the training client instead of the server.
 */
import React from 'react';
import { Game } from './game';
import { TableClientProvider } from '../socket';
import { TRAINING_ROOM_ID, trainingClient } from '@/training/session';

export default function TrainingScreen() {
  return (
    <TableClientProvider value={trainingClient}>
      <Game roomId={TRAINING_ROOM_ID} />
    </TableClientProvider>
  );
}
