import { statusOf } from './alert';

describe('statusOf', () => {
  it("donne l'état d'une alerte", () => {
    expect(statusOf({})).toBe('ACTIVE');
    expect(statusOf({ acknowledgedAt: 1 })).toBe('ACKNOWLEDGED');
    expect(statusOf({ acknowledgedAt: 1, resolvedAt: 2 })).toBe('RESOLVED');
    expect(statusOf({ resolvedAt: 2 })).toBe('RESOLVED');
  });
});
