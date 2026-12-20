/**
 * The draw engine for Secret Santa, Sorted.
 *
 * A Secret Santa draw is a perfect matching in a bipartite graph:
 * every giver on the left must be matched to exactly one receiver on the right,
 * nobody draws themselves, and some giver -> receiver pairs are off-limits
 * (couples, flatmates, last year's pair...).
 *
 * - `draw` finds a valid assignment with Kuhn's augmenting-path algorithm on a
 *   randomly shuffled graph, so every valid draw is reachable and the result is
 *   unpredictable. When no valid draw exists it returns a Hall's-theorem witness:
 *   a group of k people who, between them, are only allowed to give to k-1 people.
 * - `repairDropout` removes one person after the draw and fixes the matching with
 *   the shortest augmenting path, so the fewest possible people get a new match and
 *   everyone else keeps theirs. Nobody (not even the organiser) has to see who had whom.
 *
 * Pure functions, no AWS calls: unit-tested in tests/draw.test.ts.
 */

export type Assignment = Record<string, string>; // giverId -> receiverId

export interface Exclusion {
  giver: string;
  receiver: string;
}

export type Rng = () => number;

export type DrawResult =
  | { ok: true; assignment: Assignment; mutualPairs: number }
  | { ok: false; reason: string; blockedGroup: string[] };

export type RepairResult =
  | { ok: true; assignment: Assignment; changedGivers: string[]; strategy: 'splice' | 'reroute' }
  | { ok: false; reason: string };

const pairKey = (giver: string, receiver: string) => `${giver}\u0000${receiver}`;

export function forbiddenSet(exclusions: Exclusion[]): Set<string> {
  return new Set(exclusions.map((e) => pairKey(e.giver, e.receiver)));
}

export function isAllowed(giver: string, receiver: string, forbidden: Set<string>): boolean {
  return giver !== receiver && !forbidden.has(pairKey(giver, receiver));
}

function shuffle<T>(items: T[], rng: Rng): T[] {
  const a = [...items];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function countMutualPairs(assignment: Assignment): number {
  let n = 0;
  for (const [g, r] of Object.entries(assignment)) {
    if (assignment[r] === g && g < r) n++;
  }
  return n;
}

/** One randomised run of Kuhn's algorithm. Returns the matching or the Hall witness. */
function kuhn(
  people: string[],
  forbidden: Set<string>,
  rng: Rng,
): { assignment: Assignment } | { blockedGroup: string[] } {
  const givers = shuffle(people, rng);
  const adjacency = new Map<string, string[]>();
  for (const g of givers) {
    adjacency.set(g, shuffle(people.filter((r) => isAllowed(g, r, forbidden)), rng));
  }
  const giverOf = new Map<string, string>(); // receiver -> giver

  for (const start of givers) {
    const visitedReceivers = new Set<string>();
    const visitedGivers = new Set<string>();
    const tryGiver = (g: string): boolean => {
      visitedGivers.add(g);
      for (const r of adjacency.get(g)!) {
        if (visitedReceivers.has(r)) continue;
        visitedReceivers.add(r);
        const current = giverOf.get(r);
        if (current === undefined || tryGiver(current)) {
          giverOf.set(r, g);
          return true;
        }
      }
      return false;
    };
    if (!tryGiver(start)) {
      // Every giver we visited can only give to receivers we visited, and those
      // receivers are all taken by other visited givers: |S| givers, |S|-1 receivers.
      return { blockedGroup: [...visitedGivers] };
    }
  }
  const assignment: Assignment = {};
  for (const [r, g] of giverOf) assignment[g] = r;
  return { assignment };
}

/**
 * Make a draw. Tries a few random matchings and keeps the first one with no
 * mutual pairs (A gives to B and B gives to A), which feels less "rigged".
 */
export function draw(
  people: string[],
  exclusions: Exclusion[],
  rng: Rng = Math.random,
  attempts = 50,
): DrawResult {
  const unique = [...new Set(people)];
  if (unique.length < 3) {
    return { ok: false, reason: 'You need at least 3 people for a Secret Santa.', blockedGroup: [] };
  }
  const forbidden = forbiddenSet(exclusions);
  let best: Assignment | null = null;
  let bestMutual = Infinity;
  for (let i = 0; i < attempts; i++) {
    const run = kuhn(unique, forbidden, rng);
    if ('blockedGroup' in run) {
      // Kuhn's algorithm is exact: if it fails once, no valid draw exists at all.
      const group = run.blockedGroup;
      return {
        ok: false,
        reason:
          group.length === 1
            ? 'One person is excluded from giving to everyone else.'
            : `These ${group.length} people can only give to ${group.length - 1} people between them. Remove an exclusion that involves them.`,
        blockedGroup: group,
      };
    }
    const mutual = countMutualPairs(run.assignment);
    if (mutual < bestMutual) {
      best = run.assignment;
      bestMutual = mutual;
    }
    if (mutual === 0) break;
  }
  return { ok: true, assignment: best!, mutualPairs: bestMutual };
}

/**
 * Someone drops out after the draw. Keep everybody else's match if at all possible.
 *
 * 1. Splice: the person who was buying for the dropout now buys for the dropout's
 *    receiver. One person changes. Works unless that pair is excluded or is themselves.
 * 2. Reroute: otherwise find the shortest augmenting path (BFS) from the orphaned giver
 *    to the orphaned receiver through the current matching. Only the givers on the path
 *    change, which is the fewest changes any valid fix can make.
 */
export function repairDropout(
  assignment: Assignment,
  dropout: string,
  exclusions: Exclusion[],
): RepairResult {
  const forbidden = forbiddenSet(exclusions);
  const next: Assignment = { ...assignment };
  const orphanedReceiver = next[dropout];
  const orphanedGiver = Object.keys(next).find((g) => next[g] === dropout);
  delete next[dropout];

  if (orphanedReceiver === undefined || orphanedGiver === undefined) {
    return { ok: false, reason: 'That person is not part of the current draw.' };
  }
  const remaining = Object.keys(next).length;
  if (remaining < 2) {
    return { ok: false, reason: 'Not enough people left for a Secret Santa.' };
  }

  // 1. Splice
  if (isAllowed(orphanedGiver, orphanedReceiver, forbidden)) {
    next[orphanedGiver] = orphanedReceiver;
    return { ok: true, assignment: next, changedGivers: [orphanedGiver], strategy: 'splice' };
  }

  // 2. Shortest augmenting path. The orphaned giver has no receiver yet;
  //    the orphaned receiver is the only receiver without a giver.
  delete next[orphanedGiver];
  const giverOf = new Map<string, string>();
  for (const [g, r] of Object.entries(next)) giverOf.set(r, g);
  const people = [...Object.keys(next), orphanedGiver];

  const parent = new Map<string, { giver: string; receiver: string } | null>();
  parent.set(orphanedGiver, null);
  const queue = [orphanedGiver];
  let endGiver: string | null = null;

  while (queue.length && endGiver === null) {
    const g = queue.shift()!;
    for (const r of people) {
      if (!isAllowed(g, r, forbidden)) continue;
      if (r === orphanedReceiver) {
        endGiver = g;
        break;
      }
      const owner = giverOf.get(r);
      if (owner !== undefined && !parent.has(owner)) {
        // owner gives up r to g, and then needs a new receiver themselves
        parent.set(owner, { giver: g, receiver: r });
        queue.push(owner);
      }
    }
  }

  if (endGiver === null) {
    return {
      ok: false,
      reason: 'No valid way to fix the draw with these exclusions. Remove an exclusion or redraw.',
    };
  }

  const changed: string[] = [];
  let g: string = endGiver;
  let receiver = orphanedReceiver;
  for (;;) {
    next[g] = receiver;
    changed.push(g);
    const step = parent.get(g);
    if (!step) break;
    receiver = step.receiver;
    g = step.giver;
  }
  return { ok: true, assignment: next, changedGivers: changed.reverse(), strategy: 'reroute' };
}

/** Check an assignment is a valid Secret Santa: a bijection with no self-gifts or exclusions. */
export function isValidAssignment(
  people: string[],
  assignment: Assignment,
  exclusions: Exclusion[],
): boolean {
  const forbidden = forbiddenSet(exclusions);
  const givers = Object.keys(assignment);
  const receivers = Object.values(assignment);
  if (givers.length !== people.length) return false;
  if (new Set(receivers).size !== receivers.length) return false;
  const set = new Set(people);
  return givers.every(
    (g) => set.has(g) && set.has(assignment[g]) && isAllowed(g, assignment[g], forbidden),
  );
}
