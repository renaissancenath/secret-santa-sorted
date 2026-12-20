import { describe, expect, it } from 'vitest';
import { SantaService } from '../amplify/functions/santa-api/service';
import { MemoryStore } from '../amplify/functions/santa-api/store';
import { faqAnswer } from '../amplify/functions/santa-api/help';
import { localCedar } from './helpers/cedar';

describe('Kindness Stocking', () => {
  it('adds a handover only with a photo, and counts it straight away', async () => {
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
    await expect(svc.pledge(org, groupId, { item: 'blanket', qty: 2 })).rejects.toThrow(/photo/);
    await expect(svc.pledge(org, groupId, { item: 'blanket', qty: 2, photoKey: '../x' })).rejects.toThrow(/photo/);
    await expect(svc.pledge({ id: 'stranger' }, groupId, { item: 'socks', photoKey: 'deeds/s.jpg' })).rejects.toThrow();
    await expect(svc.pledge(org, groupId, { item: 'yacht', photoKey: 'deeds/y.jpg' })).rejects.toThrow();
    const r = await svc.pledge({ id: 'a' }, groupId, { item: 'socks', qty: 5, photoKey: 'deeds/socks.jpg' });
    expect(r.points).toBeGreaterThan(0);
    await svc.pledge(org, groupId, { item: 'blanket', qty: 2, photoKey: 'deeds/blanket.jpg' });
    const view = await svc.getGroupView({ id: 'a' }, groupId);
    expect(view.kindness).toMatchObject({ cause: 'Winter kits for a night shelter', goal: 20, total: 7, promised: 0 });
    expect(view.kindness.totals).toEqual({ blanket: 2, socks: 5 });
    expect(view.kindness.cities.sort()).toEqual(['Delhi', 'Pune']);
    expect(view.kindness.recent.every((p) => p.proofKey)).toBe(true);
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
