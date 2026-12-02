import { isNewer } from '../src/lib/version';

describe('isNewer', () => {
  it('reports an update only when the deployed version differs', () => {
    expect(isNewer('abc1234-202612022300', 'abc1234-202612022300')).toBe(false);
    expect(isNewer('def5678-202612030900', 'abc1234-202612022300')).toBe(true);
    expect(isNewer(undefined, 'abc1234-202612022300')).toBe(false);
  });
});
