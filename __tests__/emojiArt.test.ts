import { EMOJI } from '@/components/game/reactions';
import { AVATAR_EMOJI } from '@/utils/avatars';
import { animatedEmojiImage, emojiImage } from '@/utils/emojiArt';
import { RANKS } from '@/utils/stats';

// Every emoji the app draws should have its 3D picture, so none falls back to the phone's own style.
describe('emoji pictures', () => {
  it.each(AVATAR_EMOJI)('avatar %s has a picture', (glyph) => {
    expect(emojiImage(glyph)).toBeDefined();
  });

  it.each(EMOJI.flatMap((r) => (r.kind === 'emoji' ? [r.glyph] : [])))('reaction %s has a picture', (glyph) => {
    expect(emojiImage(glyph)).toBeDefined();
  });

  // Fluent Emoji Animated has no 😡 or 👑; those keep the bounce in ReactionBubble.
  it.each(EMOJI.flatMap((r) => (r.kind === 'emoji' && !['😡', '👑'].includes(r.glyph) ? [r.glyph] : [])))(
    'reaction %s has a moving picture',
    (glyph) => {
      expect(animatedEmojiImage(glyph)).toBeDefined();
    },
  );

  it.each(RANKS.map((r) => r.emoji))('rank %s has a picture', (glyph) => {
    expect(emojiImage(glyph)).toBeDefined();
  });

  it('has no avatar listed twice', () => {
    expect(new Set(AVATAR_EMOJI).size).toBe(AVATAR_EMOJI.length);
  });
});
