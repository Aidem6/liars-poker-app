import { isNameAllowed, nameProblem } from '../utils/nameFilter';

// The same cases as the server's tests/test_names.py.
const BAD = [
  'fuck', 'F.U.C.K', 'fuuuck', 'a$$', 'sh1t', 'Kurwa', 'kurrrwa', 'Chuj', 'ASS', 'a s s',
  'dick', 'KYS', 'N1gga', 'Pizda', 'spierdalaj', 'Hitler88', 'kill yourself', 'Jebać',
  'f uck', 'fu ck', 'Jo Shitty', 'big shit',
];
const GOOD = [
  'Cassandra', 'Scunthorpe', 'Hancock', 'Dickens', 'As', 'Kasia_77', 'Assassin', 'therapist',
  'grapes', 'torpedo', 'Peacock', 'Swanky', 'Shiitake', 'Nigel', 'Niger', 'Michał', 'AceHunter',
  'Analyst', 'Pedal', 'Raccoon', 'Player', 'Bluffotron', 'Hans Hitchcock', 'Hans Hit', 'Shuja',
  'Pornchai',
];

describe('name filter', () => {
  it.each(BAD)('refuses %s', (name) => expect(isNameAllowed(name)).toBe(false));
  it.each(GOOD)('allows %s', (name) => expect(isNameAllowed(name)).toBe(true));
  it('says nothing about an empty field', () => expect(nameProblem('  ')).toBeNull());
});
