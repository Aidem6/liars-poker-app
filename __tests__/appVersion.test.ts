import { compareVersions, updateNeed } from '../utils/appVersion';

describe('app version check', () => {
  test('compares number by number', () => {
    expect(compareVersions('1.2.10', '1.2.9')).toBe(1);
    expect(compareVersions('1.3', '1.3.0')).toBe(0);
    expect(compareVersions('1.2.0', '1.10.0')).toBe(-1);
  });

  test('required below min, available below latest', () => {
    const v = { min: '1.3.0', latest: '1.4.0' };
    expect(updateNeed('1.2.5', v)).toBe('required');
    expect(updateNeed('1.3.0', v)).toBe('available');
    expect(updateNeed('1.4.0', v)).toBe('none');
    expect(updateNeed('1.5.0', v)).toBe('none');
  });

  test('nothing to show without versions', () => {
    expect(updateNeed('1.0.0', undefined)).toBe('none');
    expect(updateNeed('1.0.0', {})).toBe('none');
  });
});
