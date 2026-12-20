import { describe, expect, it } from 'vitest';
import { SantaService, HttpError } from '../amplify/functions/santa-api/service';
import { MemoryStore } from '../amplify/functions/santa-api/store';
import { localCedar } from './helpers/cedar';

const people = {
  org: { id: 'u-org' },
  ana: { id: 'u-ana' },
  ben: { id: 'u-ben' },
  cai: { id: 'u-cai' },
  dev: { id: 'u-dev' },
};

async function setup() {
  const store = new MemoryStore();
  const svc = new SantaService(store, undefined, localCedar);
  const { groupId, inviteCode } = await svc.createGroup(people.org, {
    name: 'Hostel Wing B',
    budget: 800,
    currency: 'INR',
    exchangeDate: '2026-12-25',
    me: { name: 'Riya', city: 'Pune' },
  });
  await svc.joinGroup(people.ana, { code: inviteCode, name: 'Ana', city: 'Delhi' });
  await svc.joinGroup(people.ben, { code: inviteCode, name: 'Ben', city: 'Bengaluru' });
  await svc.joinGroup(people.cai, { code: inviteCode, name: 'Cai', city: 'Kolkata' });
  await svc.joinGroup(people.dev, { code: inviteCode, name: 'Dev', city: 'Mumbai' });
  return { store, svc, groupId, inviteCode };
}

describe('SantaService', () => {
  it('runs a full exchange without the organiser ever seeing the matches', async () => {
    const { svc, groupId } = await setup();
    await svc.updateMe(people.ana, groupId, { wishlist: ['Wool socks', 'A good thriller'], deliveryNote: 'Flat 4B' });
    await svc.addExclusion(people.org, groupId, { giver: people.ana.id, receiver: people.ben.id });

    const result = await svc.runDraw(people.org, groupId);
    expect(result).toEqual({ ok: true, matched: 5 });

    const orgView = await svc.getGroupView(people.org, groupId);
    expect(orgView.myMatch).not.toBeNull();
    expect(orgView.members.every((m) => !('wishlist' in m))).toBe(true);

    // Each person sees exactly their own match, and the receivers are all distinct.
    const seen = new Set<string>();
    for (const u of Object.values(people)) {
      const view = await svc.getGroupView(u, groupId);
      expect(view.myMatch).not.toBeNull();
      seen.add(view.myMatch!.name);
    }
    expect(seen.size).toBe(5);

    // Whoever drew Ana sees her wishlist and delivery note.
    for (const u of Object.values(people)) {
      const view = await svc.getGroupView(u, groupId);
      if (view.myMatch!.name === 'Ana') {
        expect(view.myMatch!.wishlist).toEqual(['Wool socks', 'A good thriller']);
        expect(view.myMatch!.deliveryNote).toBe('Flat 4B');
      }
    }
  });

  it('repairs a late dropout and only flags the people whose match changed', async () => {
    const { svc, store, groupId } = await setup();
    await svc.runDraw(people.org, groupId);
    const before = new Map((await store.listAssignments(groupId)).map((a) => [a.giver, a.receiver]));

    const out = await svc.dropOut(people.org, groupId, { userId: people.cai.id });
    expect(out.ok).toBe(true);
    expect(out.changed).toBeGreaterThanOrEqual(1);

    const after = await store.listAssignments(groupId);
    expect(after).toHaveLength(4);
    expect(after.some((a) => a.receiver === people.cai.id || a.giver === people.cai.id)).toBe(false);
    for (const a of after) {
      if (a.changedAt) expect(a.receiver).not.toBe(before.get(a.giver));
      else expect(a.receiver).toBe(before.get(a.giver));
    }
    expect(after.filter((a) => a.changedAt)).toHaveLength(out.changed);

    // The dropout no longer sees a match.
    const caiView = await svc.getGroupView(people.cai, groupId);
    expect(caiView.myMatch).toBeNull();
  });

  it('explains an impossible draw by name', async () => {
    const { svc, groupId } = await setup();
    for (const u of [people.ana, people.ben, people.cai, people.org]) {
      await svc.addExclusion(people.org, groupId, { giver: u.id, receiver: people.dev.id, mutual: false });
    }
    const result = await svc.runDraw(people.org, groupId);
    expect(result.ok).toBe(false);
    expect((result as { blockedNames: string[] }).blockedNames.length).toBeGreaterThan(1);
  });

  it('keeps organiser-only actions for the organiser', async () => {
    const { svc, groupId } = await setup();
    await expect(svc.runDraw(people.ana, groupId)).rejects.toBeInstanceOf(HttpError);
    await expect(svc.dropOut(people.ana, groupId, { userId: people.ben.id })).rejects.toBeInstanceOf(HttpError);
  });

  it('closes joining after the draw and lets people mark gifts shipped', async () => {
    const { svc, groupId, inviteCode } = await setup();
    await svc.runDraw(people.org, groupId);
    await expect(svc.joinGroup({ id: 'u-late' }, { code: inviteCode, name: 'Late', city: 'Goa' })).rejects.toThrow(
      /already been drawn/,
    );
    await svc.markShipped(people.ana, groupId, {});
    let shippedSeen = 0;
    for (const u of Object.values(people)) {
      const view = await svc.getGroupView(u, groupId);
      if (view.mySanta?.shippedAt) shippedSeen++;
    }
    expect(shippedSeen).toBe(1);
  });
});
