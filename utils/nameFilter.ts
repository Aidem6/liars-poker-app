/**
 * Keeps offensive player names off the table (App Store guideline 1.2).
 *
 * A copy of the server's `server/names.py` (keep the lists in sync), so the
 * player hears why right away instead of quietly showing up as "Player".
 * The server has the final say.
 */

/** Offensive even inside a longer name. */
const ANYWHERE = [
  // English
  'fuck', 'fck', 'shit', 'cunt', 'nigger', 'nigga', 'faggot', 'bitch', 'whore', 'slut',
  'asshole', 'bastard', 'dildo', 'porn', 'penis', 'vagina', 'pussy', 'twat', 'wank',
  'jizz', 'retard', 'tranny', 'molest', 'pedophil', 'paedophil', 'hitler', 'blowjob',
  'handjob', 'cocksuck', 'killyourself',
  // Polish
  'kurw', 'chuj', 'huj', 'pizd', 'pierdol', 'pierdal', 'jebac', 'jeban', 'jebie', 'jebn',
  'zjeb', 'dziwk', 'cwel', 'kutas', 'cipk',
];
/** Only offensive on their own: they also hide in normal words ("ass" in "Cassandra"). */
const WHOLE_WORDS = [
  'ass', 'cum', 'tit', 'tits', 'dick', 'cock', 'fag', 'nazi', 'kkk', 'kys', 'rape',
  'rapist', 'pedo', 'nonce', 'spic', 'chink', 'kike', 'coon', 'anal', 'anus',
  'cipa', 'ciota', 'fiut', 'szmata',
];
/** Real words that contain an ANYWHERE word. */
const ALLOWED = ['scunthorpe', 'penistone', 'swank', 'shiitake', 'matsushita', 'shuja', 'pornchai'];

/** Look-alikes people use to slip past filters, and Polish letters. */
const LOOK_ALIKES: Record<string, string> = {
  '0': 'o', '1': 'i', '3': 'e', '4': 'a', '5': 's', '7': 't', '8': 'b',
  '@': 'a', $: 's', '!': 'i', '|': 'i', '+': 't', '€': 'e',
  ą: 'a', ć: 'c', ę: 'e', ł: 'l', ń: 'n', ó: 'o', ś: 's', ź: 'z', ż: 'z',
};

/** "ass" -> "a{1,}s{2,}": also matches "aaasss", never "as". */
const stretchy = (word: string) => word.replace(/(.)\1*/g, (run) => `${run[0]}{${run.length},}`);
const anyOf = (words: string[], flags = '') => new RegExp(words.map(stretchy).join('|'), flags);

const ANYWHERE_RE = anyOf(ANYWHERE, 'y');
const WHOLE_RE = new RegExp(`^(?:${WHOLE_WORDS.map(stretchy).join('|')})$`);
const ALLOWED_RE = anyOf(ALLOWED, 'g');

function plain(name: string): string {
  let text = Array.from(name.toLowerCase(), (ch) => LOOK_ALIKES[ch] ?? ch).join('');
  try {
    text = text.normalize('NFKD').replace(/[̀-ͯ]/g, '');
  } catch {
    // No normalize(): the Polish letters above are already handled.
  }
  return text;
}

/**
 * Whether an ANYWHERE word shows up in the words glued together ("f.u.c.k").
 * A hit that starts partway into a word of 3+ letters and runs on into the next
 * word only exists because of the gluing ("Hans Hitchcock"), so it doesn't count.
 */
function hasAnywhereWord(words: string[]): boolean {
  const text = words.join('');
  const wordAt: { start: number; end: number }[] = [];
  let start = 0;
  for (const word of words) {
    for (let i = 0; i < word.length; i++) wordAt.push({ start, end: start + word.length });
    start += word.length;
  }
  for (let i = 0; i < text.length; i++) {
    ANYWHERE_RE.lastIndex = i;
    const hit = ANYWHERE_RE.exec(text);
    if (!hit) continue;
    const { start: from, end: to } = wordAt[i];
    const glued = i > from && to - from >= 3 && i + hit[0].length > to;
    if (!glued) return true;
  }
  return false;
}

export function isNameAllowed(name: string): boolean {
  const words = plain(name).split(/[^a-z]+/).filter(Boolean);
  const letters = words.join('');
  if (hasAnywhereWord(words.map((word) => word.replace(ALLOWED_RE, '')).filter(Boolean))) return false;
  return ![...words, letters].some((word) => WHOLE_RE.test(word));
}

export const NAME_NOT_ALLOWED = "That name isn't allowed. Please pick another one.";

/** The message to show under a name field, or null when the name is fine. */
export const nameProblem = (name: string) => (name.trim() && !isNameAllowed(name) ? NAME_NOT_ALLOWED : null);
