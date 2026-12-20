import { describe, expect, it } from 'vitest';
import { localCedar } from './helpers/cedar';

const base = { groupId: 'g1', drawn: true, callerActive: true };

describe('Cedar wishlist policies', () => {
  it('lets you read your own letter', async () => {
    expect(await localCedar.canReadWishlist({ ...base, caller: 'ana', owner: 'ana', drawn: false })).toBe(true);
  });
  it('lets your Secret Santa read it after the draw', async () => {
    expect(await localCedar.canReadWishlist({ ...base, caller: 'ben', owner: 'ana', santa: 'ben' })).toBe(true);
  });
  it('keeps it from everyone else, the organiser included', async () => {
    expect(await localCedar.canReadWishlist({ ...base, caller: 'org', owner: 'ana', santa: 'ben' })).toBe(false);
    expect(await localCedar.canReadWishlist({ ...base, caller: 'org', owner: 'ana' })).toBe(false);
  });
  it('keeps it hidden before the draw', async () => {
    expect(await localCedar.canReadWishlist({ ...base, caller: 'ben', owner: 'ana', santa: 'ben', drawn: false })).toBe(false);
  });
  it('locks out someone who dropped out', async () => {
    expect(await localCedar.canReadWishlist({ ...base, caller: 'ben', owner: 'ana', santa: 'ben', callerActive: false })).toBe(false);
  });
  it('shows the full list only on exchange day', async () => {
    expect(await localCedar.canViewAllMatches({ caller: 'ana', groupId: 'g1', isMember: true, revealDay: false })).toBe(false);
    expect(await localCedar.canViewAllMatches({ caller: 'ana', groupId: 'g1', isMember: true, revealDay: true })).toBe(true);
    expect(await localCedar.canViewAllMatches({ caller: 'eve', groupId: 'g1', isMember: false, revealDay: true })).toBe(false);
  });
});
