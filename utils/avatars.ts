/**
 * The pictures a player can choose, in the picker's tabs. Each glyph is drawn
 * as a 3D emoji (utils/emojiArt.ts). The glyph is what the profile stores, so
 * the list can grow without breaking saved picks; keep glyphs unique.
 * The robot (🤖) is left out on purpose: it marks bots at the table.
 */

export interface AvatarPick {
  glyph: string;
  /** Read out by screen readers. */
  name: string;
}

export interface AvatarCategory {
  id: string;
  title: string;
  items: AvatarPick[];
}

export const AVATAR_CATEGORIES: AvatarCategory[] = [
  {
    id: 'faces',
    title: 'Faces',
    items: [
      { glyph: '🙂', name: 'Slightly smiling face' },
      { glyph: '😎', name: 'Smiling face with sunglasses' },
      { glyph: '🤠', name: 'Cowboy hat face' },
      { glyph: '🥸', name: 'Disguised face' },
      { glyph: '🤓', name: 'Nerd face' },
      { glyph: '🤥', name: 'Lying face' },
      { glyph: '🤫', name: 'Shushing face' },
      { glyph: '😏', name: 'Smirking face' },
      { glyph: '🧐', name: 'Face with monocle' },
      { glyph: '🤑', name: 'Money-mouth face' },
      { glyph: '🤩', name: 'Star-struck' },
      { glyph: '🥳', name: 'Partying face' },
      { glyph: '😈', name: 'Smiling face with horns' },
      { glyph: '😇', name: 'Smiling face with halo' },
      { glyph: '🤡', name: 'Clown face' },
      { glyph: '🤯', name: 'Exploding head' },
    ],
  },
  {
    id: 'people',
    title: 'People',
    items: [
      { glyph: '👦', name: 'Boy' },
      { glyph: '👧', name: 'Girl' },
      { glyph: '👱', name: 'Person: blond hair' },
      { glyph: '👱‍♀️', name: 'Woman: blond hair' },
      { glyph: '🧔', name: 'Person: beard' },
      { glyph: '👨‍🦱', name: 'Man: curly hair' },
      { glyph: '👩‍🦱', name: 'Woman: curly hair' },
      { glyph: '👨‍🦰', name: 'Man: red hair' },
      { glyph: '👩‍🦰', name: 'Woman: red hair' },
      { glyph: '👴', name: 'Old man' },
      { glyph: '👵', name: 'Old woman' },
      { glyph: '🕵️', name: 'Detective' },
      { glyph: '🥷', name: 'Ninja' },
      { glyph: '🤴', name: 'Prince' },
      { glyph: '👸', name: 'Princess' },
      { glyph: '🎅', name: 'Santa Claus' },
    ],
  },
  {
    id: 'animals',
    title: 'Animals',
    items: [
      { glyph: '🦊', name: 'Fox' },
      { glyph: '🐼', name: 'Panda' },
      { glyph: '🐸', name: 'Frog' },
      { glyph: '🐙', name: 'Octopus' },
      { glyph: '🦉', name: 'Owl' },
      { glyph: '🐯', name: 'Tiger face' },
      { glyph: '🐵', name: 'Monkey face' },
      { glyph: '🐻', name: 'Bear' },
      { glyph: '🦁', name: 'Lion' },
      { glyph: '🐺', name: 'Wolf' },
      { glyph: '🐱', name: 'Cat face' },
      { glyph: '🐶', name: 'Dog face' },
      { glyph: '🐨', name: 'Koala' },
      { glyph: '🐔', name: 'Chicken' },
      { glyph: '🐰', name: 'Rabbit face' },
      { glyph: '🐧', name: 'Penguin' },
    ],
  },
  {
    id: 'fantasy',
    title: 'Fantasy',
    items: [
      { glyph: '🦄', name: 'Unicorn' },
      { glyph: '🐲', name: 'Dragon face' },
      { glyph: '👽', name: 'Alien' },
      { glyph: '👻', name: 'Ghost' },
      { glyph: '💀', name: 'Skull' },
      { glyph: '👾', name: 'Alien monster' },
      { glyph: '🧙', name: 'Mage' },
      { glyph: '🧛', name: 'Vampire' },
      { glyph: '🧚', name: 'Fairy' },
      { glyph: '🧞', name: 'Genie' },
      { glyph: '🧟', name: 'Zombie' },
      { glyph: '🦸', name: 'Superhero' },
      { glyph: '🧝', name: 'Elf' },
      { glyph: '👹', name: 'Ogre' },
      { glyph: '🎃', name: 'Jack-o-lantern' },
    ],
  },
  {
    id: 'table',
    title: 'Table',
    items: [
      { glyph: '🎩', name: 'Top hat' },
      { glyph: '🃏', name: 'Joker' },
      { glyph: '♠️', name: 'Spade suit' },
      { glyph: '♥️', name: 'Heart suit' },
      { glyph: '🎲', name: 'Game die' },
      { glyph: '🎰', name: 'Slot machine' },
      { glyph: '💰', name: 'Money bag' },
      { glyph: '💎', name: 'Gem stone' },
      { glyph: '👑', name: 'Crown' },
      { glyph: '🍀', name: 'Four leaf clover' },
      { glyph: '🔥', name: 'Fire' },
      { glyph: '🥂', name: 'Clinking glasses' },
    ],
  },
];

const BY_GLYPH = new Map(AVATAR_CATEGORIES.flatMap((c) => c.items.map((item) => [item.glyph, item] as const)));

/** Every glyph a player may pick, in the order the picker shows them. */
export const AVATAR_EMOJI: string[] = [...BY_GLYPH.keys()];

export const findAvatar = (glyph: string): AvatarPick | undefined => BY_GLYPH.get(glyph);

/** The tab a glyph sits in, so the picker opens where the current pick is. */
export const categoryOf = (glyph: string): string =>
  AVATAR_CATEGORIES.find((c) => c.items.some((item) => item.glyph === glyph))?.id ?? AVATAR_CATEGORIES[0].id;
