import { describe, expect, it } from 'vitest';
import { SantaService } from '../amplify/functions/santa-api/service';
import { MemoryStore } from '../amplify/functions/santa-api/store';
import { faqAnswer } from '../amplify/functions/santa-api/help';

describe('Kindness Stocking', () => {
  it('collects pledges from members and totals them', async () => {
    const svc = new SantaService(new MemoryStore());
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

    const view = await svc.getGroupView({ id: 'a' }, groupId);
    expect(view.kindness).toMatchObject({ cause: 'Winter kits for a night shelter', goal: 20, total: 7 });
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
