import { describe, expect, it } from 'vitest';
import { draw, isValidAssignment, repairDropout, type Exclusion } from '../amplify/functions/santa-api/draw';

/** Small seeded RNG so failures are reproducible. */
function seeded(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 2 ** 32;
  };
}

const couple = (a: string, b: string): Exclusion[] => [
  { giver: a, receiver: b },
  { giver: b, receiver: a },
];

describe('draw', () => {
  it('produces a valid derangement for a simple group', () => {
    const people = ['ana', 'ben', 'cai', 'dev', 'eli'];
    for (let seed = 1; seed <= 200; seed++) {
      const result = draw(people, [], seeded(seed));
      expect(result.ok).toBe(true);
      if (result.ok) expect(isValidAssignment(people, result.assignment, [])).toBe(true);
    }
  });

  it('respects couples and one-way exclusions', () => {
    const people = ['ana', 'ben', 'cai', 'dev', 'eli', 'fay'];
    const exclusions = [...couple('ana', 'ben'), ...couple('cai', 'dev'), { giver: 'eli', receiver: 'fay' }];
    for (let seed = 1; seed <= 200; seed++) {
      const result = draw(people, exclusions, seeded(seed));
      expect(result.ok).toBe(true);
      if (result.ok) expect(isValidAssignment(people, result.assignment, exclusions)).toBe(true);
    }
  });

  it('finds the only valid draw when exclusions leave exactly one', () => {
    // a->b->c->a is the only allowed cycle
    const people = ['a', 'b', 'c'];
    const exclusions: Exclusion[] = [
      { giver: 'a', receiver: 'c' },
      { giver: 'b', receiver: 'a' },
      { giver: 'c', receiver: 'b' },
    ];
    const result = draw(people, exclusions, seeded(7));
    expect(result).toMatchObject({ ok: true, assignment: { a: 'b', b: 'c', c: 'a' } });
  });

  it('explains an impossible draw with the blocked group', () => {
    // Nobody may give to dev, so dev cannot be anybody's receiver.
    const people = ['ana', 'ben', 'cai', 'dev'];
    const exclusions = ['ana', 'ben', 'cai'].map((g) => ({ giver: g, receiver: 'dev' }));
    const result = draw(people, exclusions, seeded(3));
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.blockedGroup.length).toBeGreaterThanOrEqual(2);
      expect(result.reason).toMatch(/can only give to/);
    }
  });

  it('needs at least three people', () => {
    expect(draw(['a', 'b'], []).ok).toBe(false);
  });

  it('avoids mutual pairs when it can', () => {
    const people = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];
    for (let seed = 1; seed <= 50; seed++) {
      const result = draw(people, [], seeded(seed));
      expect(result.ok && result.mutualPairs).toBe(0);
    }
  });
});

describe('repairDropout', () => {
  it('splices the dropout out so only one person changes', () => {
    const assignment = { a: 'b', b: 'c', c: 'd', d: 'a' };
    const result = repairDropout(assignment, 'c', []);
    expect(result).toEqual({
      ok: true,
      assignment: { a: 'b', b: 'd', d: 'a' },
      changedGivers: ['b'],
      strategy: 'splice',
    });
  });

  it('reroutes with the fewest changes when the splice is excluded', () => {
    // b was buying for c, c for d. b -> d is excluded, so someone else must take d.
    const assignment = { a: 'b', b: 'c', c: 'd', d: 'e', e: 'a' };
    const exclusions = couple('b', 'd');
    const result = repairDropout(assignment, 'c', exclusions);
    expect(result.ok).toBe(true);
    if (result.ok) {
      const people = ['a', 'b', 'd', 'e'];
      expect(isValidAssignment(people, result.assignment, exclusions)).toBe(true);
      expect(result.strategy).toBe('reroute');
      expect(result.changedGivers.length).toBe(2);
      // Everyone not in changedGivers keeps their original receiver.
      for (const g of people) {
        if (!result.changedGivers.includes(g)) expect(result.assignment[g]).toBe(assignment[g as keyof typeof assignment]);
      }
    }
  });

  it('handles a dropout in a mutual pair (giver would get themselves)', () => {
    const assignment = { a: 'b', b: 'a', c: 'd', d: 'c' };
    const result = repairDropout(assignment, 'b', []);
    expect(result.ok).toBe(true);
    if (result.ok) expect(isValidAssignment(['a', 'c', 'd'], result.assignment, [])).toBe(true);
  });

  it('stays valid across many random draws and dropouts', () => {
    const people = Array.from({ length: 12 }, (_, i) => `p${i}`);
    const exclusions = [...couple('p0', 'p1'), ...couple('p2', 'p3'), ...couple('p4', 'p5')];
    for (let seed = 1; seed <= 100; seed++) {
      const rng = seeded(seed);
      const result = draw(people, exclusions, rng);
      if (!result.ok) throw new Error(result.reason);
      let current = result.assignment;
      let alive = [...people];
      for (let k = 0; k < 4; k++) {
        const out = alive[Math.floor(rng() * alive.length)];
        const fix = repairDropout(current, out, exclusions);
        if (!fix.ok) throw new Error(fix.reason);
        alive = alive.filter((p) => p !== out);
        expect(isValidAssignment(alive, fix.assignment, exclusions)).toBe(true);
        expect(fix.changedGivers.length).toBeLessThanOrEqual(alive.length);
        current = fix.assignment;
      }
    }
  });

  it('reports when no fix exists', () => {
    const assignment = { a: 'b', b: 'c', c: 'a' };
    // After c leaves, b must give to a, but b -> a is excluded and a cannot take a.
    const result = repairDropout(assignment, 'c', [{ giver: 'b', receiver: 'a' }]);
    expect(result.ok).toBe(false);
  });
});
