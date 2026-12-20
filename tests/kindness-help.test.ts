import { describe, expect, it } from 'vitest';
import { SantaService } from '../amplify/functions/santa-api/service';
import { MemoryStore } from '../amplify/functions/santa-api/store';
import { faqAnswer } from '../amplify/functions/santa-api/help';
import { localCedar } from './helpers/cedar';

describe('Kindness Stocking', () => {
  it('counts a pledge only once it is delivered with a photo', async () => {
    const svc = new SantaService(new MemoryStore(), undefined, localCedar);
    const org = { id: 'org' };
    const { groupId, inviteCode } = await svc.createGroup(org, {
      name: 'Zero rupee exchange',
      budget: 0,
      currency: 'INR',
      exchangeDate: '2026-12-25',
      me: { name: 'Riya', city: 'Pune' },
      kindness: { cause: 'Winter kits for a night shelter', goal: 20 },
    });
    await svc.joinGroup({ id: 'a' }, { code: inviteCode, name: 'Ana', city: 'Delhi' });
    await svc.pledge(org, groupId, { item: 'blanket', qty: 2 });
    await svc.pledge({ id: 'a' }, groupId, { item: 'socks', qty: 5 });
    await expect(svc.pledge({ id: 'stranger' }, groupId, { item: 'socks' })).rejects.toThrow();
    await expect(svc.pledge(org, groupId, { item: 'yacht' })).rejects.toThrow();

    let view = await svc.getGroupView({ id: 'a' }, groupId);
    expect(view.kindness).toMatchObject({ total: 0, promised: 7 });
    const mine = view.kindness.recent.find((r) => r.mine)!;
    const orgs = view.kindness.recent.find((r) => !r.mine)!;
    await expect(svc.deliverPledge({ id: 'a' }, groupId, orgs.id, { photoKey: 'deeds/x.jpg' })).rejects.toThrow(/Only the person/);
    await expect(svc.deliverPledge({ id: 'a' }, groupId, mine.id, {})).rejects.toThrow(/photo/);
    const r = await svc.deliverPledge({ id: 'a' }, groupId, mine.id, { photoKey: 'deeds/socks.jpg' });
    expect(r.points).toBeGreaterThan(0);
    await svc.deliverPledge(org, groupId, orgs.id, { photoKey: 'deeds/blanket.jpg' });
    view = await svc.getGroupView({ id: 'a' }, groupId);
    expect(view.kindness).toMatchObject({ cause: 'Winter kits for a night shelter', goal: 20, total: 7, promised: 0 });
    expect(view.kindness.totals).toEqual({ blanket: 2, socks: 5 });
    expect(view.kindness.cities.sort()).toEqual(['Delhi', 'Pune']);
    expect(view.group.budget).toBe(0);
  });
});

describe('Jingle fallback answers', () => {
  it('answers common questions without Bedrock', () => {
    expect(faqAnswer('how do I invite my friends?')).toMatch(/invite link/);
    expect(faqAnswer('someone wants to drop out')).toMatch(/dropped out/);
    expect(faqAnswer('gift ideas please', { budget: 0 })).toMatch(/handmade/);
    expect(faqAnswer('gift ideas please', { budget: 500, currency: 'INR' })).toMatch(/500 INR/);
    expect(faqAnswer('can I donate to a shelter')).toMatch(/Kindness Stocking/);
  });
});

describe('Jingle quick answers', () => {
  it('knows when Christmas is', () => {
    expect(faqAnswer('christmas date?')).toMatch(/25 December/);
  });
  it('still gives gift ideas for Christmas gift questions', () => {
    expect(faqAnswer('christmas gift ideas', { budget: 500, currency: 'INR' })).toMatch(/500 INR/);
  });
  it('explains the controls', () => {
    expect(faqAnswer('how do I walk around?')).toMatch(/WASD/);
  });
});
