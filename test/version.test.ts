import { formatBuildTime, isNewer } from '../src/lib/version';

describe('isNewer', () => {
  it('reports an update only when the deployed version differs', () => {
    expect(isNewer('abc1234-202612022300', 'abc1234-202612022300')).toBe(false);
    expect(isNewer('def5678-202612030900', 'abc1234-202612022300')).toBe(true);
    expect(isNewer(undefined, 'abc1234-202612022300')).toBe(false);
  });
});

describe('formatBuildTime', () => {
  it('formats a build time and ignores missing or bad values', () => {
    const s = formatBuildTime('2026-12-02T23:10:00Z', 'en-GB');
    expect(s).toMatch(/2026/);
    expect(s).toMatch(/Dec/);
    expect(formatBuildTime(undefined)).toBe('');
    expect(formatBuildTime('nonsense')).toBe('');
  });
});
